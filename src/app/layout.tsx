import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IssueForge — Modern Bug Tracker & AI Triage Copilot',
  description:
    'Dense, power-user bug tracking with embedded AI triage copilot, pgvector semantic duplicate detection, and interactive bug relationship graph.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark h-full antialiased bg-slate-950">
      <body className="min-h-full flex flex-col bg-slate-950 text-slate-100 selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
