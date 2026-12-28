"use client";

import { useEffect } from "react";

export default function PrintButton({ autoPrint = false }: { autoPrint?: boolean }) {
  useEffect(() => {
    if (autoPrint) {
      const timer = setTimeout(() => window.print(), 300);
      return () => clearTimeout(timer);
    }
  }, [autoPrint]);
  return (
    <button className="button-primary" type="button" onClick={() => window.print()}>
      Print receipt
    </button>
  );
}
