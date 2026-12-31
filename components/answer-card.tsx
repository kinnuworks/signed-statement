import type { Answer } from '@/lib/statement';
import { Clip } from './clip';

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

type Props = { answer: Answer; video?: string; /** Who signs in the video. */ who: string; status: string; children?: React.ReactNode };

export function AnswerCard({ answer, video, who, status, children }: Props) {
  return (
    <div className={`answer ${answer.step}`}>
      {video ? <Clip src={video} who={who} label={`Signed answer: ${answer.line}`} /> : <div className="clip-loading" aria-hidden />}
      <div className="in-words">
        {answer.step === 'yes' ? <p className="said">{answer.line}</p> : null}
        <p className="status">{status}</p>
        {answer.corrected.map((one) => (
          <p key={one.from} className="status">
            The machine read “{one.from}”. The signer corrected that to “{one.to}”.
          </p>
        ))}
        {children}
      </div>
    </div>
  );
}
