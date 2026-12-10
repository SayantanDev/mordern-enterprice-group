"use client";

import React from "react";
import MasterCrudSplitPage from "@/components/MasterCrudSplitPage";

export default function StaffCutterPage() {
  return (
    <MasterCrudSplitPage
      title="Cutter Staff"
      addHeading="ADD CUTTER STAFF"
      editHeading="EDIT CUTTER STAFF"
      listHeading="LIST CUTTER STAFF"
      endpoint="/api/staff"
      fields={[
        {
          key: "name",
          label: "Staff Name",
          required: true,
          type: "text",
          placeholder: "STAFF NAME",
        },
      ]}
      columns={[{ key: "name", label: "STAFF NAME" }]}
    />
  );
}
