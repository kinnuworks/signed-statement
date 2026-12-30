import { WitnessPage } from '@/components/witness-page';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <WitnessPage id={(await params).id} />;
}
