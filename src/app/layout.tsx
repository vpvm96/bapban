import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BapBan | 우리 팀 점심 서바이벌 밴픽',
  description: '뭐 먹을지 고민 끝! 인당 최대 3곳 추천 후 하나씩 BAN해서 최후의 점심 식당을 뽑는 실시간 오피스 밴픽 게임',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body className="antialiased selection:bg-rose-500/30 selection:text-rose-200">
        {children}
      </body>
    </html>
  );
}
