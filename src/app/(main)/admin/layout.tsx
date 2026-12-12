import { RequireRole } from "@/components/layout/require-role";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole roles={["admin"]}>{children}</RequireRole>;
}
