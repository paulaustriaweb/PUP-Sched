import { RequireRole } from "@/components/layout/require-role";

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole roles={["faculty", "admin"]}>{children}</RequireRole>;
}
