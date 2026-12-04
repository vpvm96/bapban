import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BAPBAN — 오늘의 점심 서바이벌 밴픽',
  description: '인당 최대 3곳을 추천하고 하나씩 BAN해서 오늘의 점심 식당을 정하는 오피스 공용 밴픽 보드',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
