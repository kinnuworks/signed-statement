import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { ReaderView } from '@/components/reader';
import { StudioShown } from '@/components/studio-shown';
import { FULL, READER, STUDIO, VIDEOS } from '@/lib/states';

/** Screens for design and checking. The live site has no such page. */
export default async function State({ params }: { params: Promise<{ name: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { name } = await params;
  if (STUDIO[name]) return <StudioShown name={name} />;
  const code = `data:image/svg+xml,${encodeURIComponent(await QRCode.toString('http://localhost:4400/s/example#a-key-as-long-as-a-real-one-is&a=a1', { type: 'svg', margin: 0 }))}`;
  if (READER[name]) return <ReaderView statement={FULL} videos={VIDEOS} codes={{ a1: code, a2: code, a3: code }} {...READER[name]} />;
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
