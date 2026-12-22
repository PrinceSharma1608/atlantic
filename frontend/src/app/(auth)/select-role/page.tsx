import type { Metadata } from "next";
import { SelectRoleForm } from "@/features/auth/components/SelectRoleForm";

export const metadata: Metadata = {
  title: "Select Role · MUJ ATLANTIC",
};

export default function SelectRolePage() {
  return <SelectRoleForm />;
}
