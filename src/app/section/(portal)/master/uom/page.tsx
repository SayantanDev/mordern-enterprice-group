"use client";

import React from "react";
import MasterCrudSplitPage from "@/components/MasterCrudSplitPage";

export default function UomPage() {
  return (
    <MasterCrudSplitPage
      title="UOM (Units Of Measurement)"
      addHeading="ADD UOM"
      editHeading="EDIT UOM"
      listHeading="LIST UOM"
      endpoint="/api/uoms"
      fields={[
        {
          key: "name",
          label: "Name",
          required: true,
          type: "text",
          placeholder: "NAME",
        },
        {
          key: "shortName",
          label: "Short Name",
          type: "text",
          placeholder: "SHORT NAME",
        },
        {
          key: "description",
          label: "Description",
          type: "textarea",
          placeholder: "DESCRIPTION",
        },
      ]}
      columns={[
        { key: "name", label: "NAME" },
        { key: "shortName", label: "CODE" },
        { key: "description", label: "DESCRIPTION" },
      ]}
    />
  );
}
