import { cn } from '@/utils/cn';

interface AppLogoProps {
  className?: string;
}

/** 应用品牌图标：白色路线折线 + 绿色终点路标，与 favicon / apple-touch-icon 保持一致 */
export function AppLogo({ className }: AppLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('size-8 shrink-0', className)}
    >
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="#09090B" stroke="#27272A" />
      <path
        d="M7 21.5L12 13.5L17 19.5L23.5 11"
        stroke="#FAFAFA"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.5" cy="11" r="3" fill="#10B981" stroke="#09090B" strokeWidth="1.5" />
    </svg>
  );
}
