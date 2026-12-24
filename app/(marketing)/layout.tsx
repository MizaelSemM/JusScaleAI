import { Newsreader } from "next/font/google";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return <div className={newsreader.variable}>{children}</div>;
}
