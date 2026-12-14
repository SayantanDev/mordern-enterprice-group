"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AddExpenseRedirectPage() {
  const router = useRouter();

  useEffect(() => {

    router.replace("/section/expenses/list-expense?add=1");
  }, [router]);


  return (      
    <div className="bg-white px-5 py-10 text-center text-sm font-medium text-slate-500">
      Opening Add Expense popup...
    </div>
  );
}
