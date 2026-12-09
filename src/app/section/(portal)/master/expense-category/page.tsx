"use client";

import React from "react";
import MasterCrudSplitPage from "@/components/MasterCrudSplitPage";

export default function ExpenseCategoryPage() {
  return (
    <MasterCrudSplitPage
      title="Expense Category"
      addHeading="ADD EXPENSE CATEGORY"
      editHeading="EDIT EXPENSE CATEGORY"
      listHeading="LIST EXPENSE CATEGORY"
      endpoint="/api/expense-categories"
      fields={[
        {
          key: "name",
          label: "Category Name",
          required: true,
          type: "text",
          placeholder: "CATEGORY NAME",
        },
        {
          key: "description",
          label: "Brand Description",
          type: "textarea",
          placeholder: "DESCRIPTION",
        },
        {
          key: "isActive",
          label: "Is Active",
          required: true,
          type: "boolean",
          defaultValue: true,
        },
      ]}
      columns={[
        { key: "name", label: "CATEGORY NAME" },
        { key: "description", label: "DESCRIPTION" },
        { key: "isActive", label: "IS ACTIVE", isBoolean: true },
      ]}
    />
  );
}
