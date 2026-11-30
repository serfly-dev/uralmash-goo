import AdminPage from '../../page';

export const dynamic = 'force-dynamic';

export default async function AdminRequestPage({ params }) {
  const { id } = await params;
  return AdminPage({ requestId: id });
}
