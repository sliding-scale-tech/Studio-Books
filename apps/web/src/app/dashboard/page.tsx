import { redirect } from "next/navigation";

/**
 * /dashboard redirects to the root dashboard at /.
 * The main dashboard lives at app/page.tsx.
 */
export default function DashboardRedirect() {
  redirect("/");
}
