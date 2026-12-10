"use client";

import React from "react";
import MasterCrudSplitPage from "@/components/MasterCrudSplitPage";

export default function ItemCategoryPage() {
  return (
    <MasterCrudSplitPage
      title="Item Category"
      addHeading="ADD ITEM CATEGORY"
      editHeading="EDIT ITEM CATEGORY"
      listHeading="LIST ITEM CATEGORY"
      endpoint="/api/item-categories"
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
          label: "Description",
          type: "textarea",
          placeholder: "DESCRIPTION",
        },
      ]}
      columns={[
        { key: "name", label: "CATEGORY NAME" },
        { key: "description", label: "DESCRIPTION" },
      ]}
    />
  );
}
