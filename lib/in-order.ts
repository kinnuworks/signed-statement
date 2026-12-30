/**
 * Every stop brings exactly one transcript, in order. A worker who cancels and signs again still has
 * the cancelled one on its way, and it must never land beside another accusation. So both sides are
 * counted, and a turn only takes the transcript with its own number.
 */
export class InOrder {
  private stops = 0;
  private transcripts = 0;

  stopped = () => ++this.stops;
  arrived = () => ++this.transcripts;
  /** Called when a turn starts. Tells whether words arriving now can be its own: earlier turns must have had theirs. */
  since = () => {
    const earlier = this.stops;
    return () => this.transcripts === earlier;
  };
}
