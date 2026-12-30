import { Reader } from '@/components/reader';

export default async function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  return <Reader id={(await params).id} />;
}
