'use client';
import { STUDIO, VIDEOS } from '@/lib/states';
import { Studio } from './studio';

export const StudioShown = ({ name }: { name: string }) => <Studio brought={STUDIO[name].statement} shown={{ ...STUDIO[name], videos: VIDEOS }} onLeave={() => undefined} />;
