import DashboardClient from "./DashboardClient";
import { cookies } from 'next/headers';
import '../admin-workspace-ui.css';
import "../opus-workspace.css";

export async function generateMetadata(){return {title:(await cookies()).get('site-language')?.value==='zh'?'管理后台':'Administration'};}

export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <DashboardClient />;
}
