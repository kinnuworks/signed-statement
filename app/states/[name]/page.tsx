import { notFound } from 'next/navigation';
import { ReaderView } from '@/components/reader';
import { StudioShown } from '@/components/studio-shown';
import { FULL, READER, STUDIO, VIDEOS } from '@/lib/states';

/** Screens for design and checking. The live site has no such page. */
export default async function State({ params }: { params: Promise<{ name: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { name } = await params;
  if (STUDIO[name]) return <StudioShown name={name} />;
  if (READER[name]) return <ReaderView statement={FULL} videos={VIDEOS} codes={{}} {...READER[name]} />;
  return (
    <ul>
      {[...Object.keys(STUDIO), ...Object.keys(READER)].map((one) => (
        <li key={one}>
          <a href={`/states/${one}`}>{one}</a>
        </li>
      ))}
    </ul>
  );
}
