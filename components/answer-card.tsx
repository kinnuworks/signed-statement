import type { Answer } from '@/lib/statement';

/** The words that disagree, marked inside the line they came from. */
export function Marked({ line, part }: { line: string; part: string }) {
  const at = part ? line.indexOf(part) : -1;
  if (at < 0) return <>{line}</>;
  return (
    <>
      {line.slice(0, at)}
      <mark className="odd">{part}</mark>
      {line.slice(at + part.length)}
    </>
  );
}

type Props = { answer: Answer; video?: string; status: string; children?: React.ReactNode };

export function AnswerCard({ answer, video, status, children }: Props) {
  return (
    <div className={`answer ${answer.step}`}>
      {video && <video src={video} controls playsInline muted preload="metadata" aria-label={`Signed answer: ${answer.line}`} />}
      <div>
        {answer.step === 'yes' ? <p className="said">{answer.line}</p> : null}
        <p className="status">{status}</p>
        {answer.respelled.map((one) => (
          <p key={one.from} className="status">
            Read as “{one.from}”. Spelling corrected to “{one.to}” by the signer.
          </p>
        ))}
        {children}
      </div>
    </div>
  );
}
