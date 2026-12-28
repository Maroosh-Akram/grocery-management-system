-- Record the customer on a sale, and allow credit (khata / udhaar) sales from the POS.

alter table public.sales
  add column if not exists customer_id uuid references public.customers(id) on delete restrict,
  add column if not exists customer_name text,
  add column if not exists customer_phone text;

create index if not exists sales_customer_created_idx
  on public.sales(customer_id, created_at desc)
  where customer_id is not null;

-- Cashiers need to look customers up at the till.
drop policy if exists customers_cashier_select on public.customers;
create policy customers_cashier_select on public.customers
  for select using (public.business_role(business_id) = 'cashier');

-- Posts a sale exactly like post_sale, then attaches the customer and, for any
-- amount paid with method 'khata', debits the customer's ledger. Runs in one
-- transaction, so a credit-limit failure leaves no sale behind.
create or replace function public.post_customer_sale(
  p_business_id uuid,
  p_branch_id uuid,
  p_terminal_id uuid,
  p_shift_id uuid,
  p_items jsonb,
  p_payments jsonb,
  p_idempotency_key text,
  p_customer_id uuid default null,
  p_customer_name text default null,
  p_customer_phone text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale_id uuid;
  v_sale public.sales%rowtype;
  v_customer public.customers%rowtype;
  v_name text := nullif(trim(p_customer_name), '');
  v_phone text := nullif(trim(p_customer_phone), '');
  v_credit numeric;
  v_balance numeric;
  v_entry_id uuid;
begin
  v_sale_id := public.post_sale(
    p_business_id, p_branch_id, p_terminal_id, p_shift_id,
    p_items, p_payments, p_idempotency_key
  );

  if p_customer_id is not null then
    select * into v_customer
    from public.customers
    where id = p_customer_id and business_id = p_business_id and active;
    if v_customer.id is null then raise exception 'Customer not found'; end if;
    v_name := v_customer.name;
    v_phone := coalesce(v_customer.phone, v_phone);
  end if;

  update public.sales
  set customer_id = p_customer_id,
      customer_name = v_name,
      customer_phone = v_phone
  where id = v_sale_id
  returning * into v_sale;

  select coalesce(sum((payment->>'amount')::numeric), 0) into v_credit
  from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb)) as payment
  where lower(trim(payment->>'method_code')) = 'khata';

  if v_credit > 0 then
    if p_customer_id is null then
      raise exception 'Select a customer for a khata (credit) sale';
    end if;
    -- A retried request returns the same sale; never debit the khata twice.
    if not exists (
      select 1 from public.customer_ledger_entries
      where customer_id = p_customer_id
        and reference_type = 'sale'
        and reference_id = v_sale_id::text
    ) then
      -- Cap the debit at the sale total in case of overpayment.
      v_credit := least(v_credit, v_sale.grand_total);
      v_balance := public.customer_balance(p_customer_id) + v_credit;
      if v_balance > v_customer.credit_limit then
        raise exception 'Credit limit exceeded';
      end if;
      insert into public.customer_ledger_entries (
        business_id, customer_id, entry_type, debit, credit, balance_after,
        reference_type, reference_id, reason, actor_id
      ) values (
        p_business_id, p_customer_id, 'sale', v_credit, 0, v_balance,
        'sale', v_sale_id::text, 'Credit sale ' || v_sale.invoice_number, auth.uid()
      ) returning id into v_entry_id;

      perform public.add_audit_event(
        p_business_id, 'post', 'customer_ledger_entry', v_entry_id::text,
        'Credit sale ' || v_sale.invoice_number,
        jsonb_build_object('debit', v_credit, 'balance_after', v_balance, 'sale_id', v_sale_id)
      );
    end if;
  end if;

  return v_sale_id;
end;
$$;

grant execute on function public.post_customer_sale(
  uuid, uuid, uuid, uuid, jsonb, jsonb, text, uuid, text, text
) to authenticated;
