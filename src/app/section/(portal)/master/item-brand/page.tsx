"use client";

import React from "react";
import MasterCrudSplitPage from "@/components/MasterCrudSplitPage";

export default function ItemBrandPage() {
  return (
    <MasterCrudSplitPage
      title="Item Brand"
      addHeading="ADD ITEM BRAND"
      editHeading="EDIT ITEM BRAND"
      listHeading="LIST ITEM BRAND"
      endpoint="/api/item-brands"
      fields={[
        {
          key: "name",
          label: "Brand Name",
          required: true,
          type: "text",
          placeholder: "BRAND NAME",
        },
        {
          key: "description",
          label: "Brand Description",
          type: "textarea",
          placeholder: "DESCRIPTION",
        },
        {
          key: "isAvailable",
          label: "Brand Avail.",
          type: "boolean",
          defaultValue: true,
        },
      ]}
      columns={[
        { key: "name", label: "BRAND NAME" },
        { key: "description", label: "DESCRIPTION" },
        { key: "isAvailable", label: "IS AVAILABLE", isBoolean: true },
      ]}
    />
  );
}
