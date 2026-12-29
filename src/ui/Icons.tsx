interface IconProps {
  className?: string;
}

const base = {
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
};

export function BoltIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M11.5 2L4.5 11H10L8.5 18L15.5 9H10L11.5 2Z" />
    </svg>
  );
}

export function CreditIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" />
      <path d="M12.5 7.5H8.5L7.5 10L8.5 12.5H12.5" />
    </svg>
  );
}

export function ScienceIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="9" r="5" />
      <path d="M4 16H7.5V14.5M16 16H12.5V14.5" />
    </svg>
  );
}

export function HeatIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M10 2.5V12" />
      <circle cx="10" cy="14" r="3" />
      <path d="M10 6H12.5M10 9H12.5" />
    </svg>
  );
}

export function TechIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="6" y="6" width="8" height="8" />
      <path d="M10 2V6M10 14V18M2 10H6M14 10H18M5 2V4M15 2V4M5 16V18M15 16V18" />
    </svg>
  );
}

export function MarketIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M2.5 16.5H17.5" />
      <path d="M3.5 13L7.5 9L11 11.5L16.5 5" />
      <path d="M13 5H16.5V8.5" />
    </svg>
  );
}

export function ContractIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 2.5H13L16 5.5V17.5H4V2.5Z" />
      <path d="M7 8H13M7 11H13M7 14H10.5" />
    </svg>
  );
}

export function OrbitIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="3.2" />
      <ellipse cx="10" cy="10" rx="8" ry="3.2" transform="rotate(-24 10 10)" />
    </svg>
  );
}

export function OverlayIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="10,3 17,7 10,11 3,7" />
      <path d="M3 10.5L10 14.5L17 10.5" />
      <path d="M3 14L10 18L17 14" />
    </svg>
  );
}

export function LogIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="3" y="3" width="14" height="14" />
      <path d="M6.5 7H13.5M6.5 10H13.5M6.5 13H10" />
    </svg>
  );
}

export function PlayIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="6,4 16,10 6,16" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PauseIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="5" y="4" width="3.5" height="12" fill="currentColor" stroke="none" />
      <rect x="11.5" y="4" width="3.5" height="12" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SpeedIcon({ className = 'w-3 h-3' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="3,5 10,10 3,15" fill="currentColor" stroke="none" />
      <polygon points="10,5 17,10 10,15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SoundOnIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="3,8 7,8 11,4.5 11,15.5 7,12 3,12" />
      <path d="M14 7.5C15.5 8.8 15.5 11.2 14 12.5" />
      <path d="M16.2 5.2C18.8 7.8 18.8 12.2 16.2 14.8" />
    </svg>
  );
}

export function SoundOffIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="3,8 7,8 11,4.5 11,15.5 7,12 3,12" />
      <path d="M14 7.5L18 12.5M18 7.5L14 12.5" />
    </svg>
  );
}

export function HelpIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="7.5" />
      <path d="M7.8 7.8C7.8 6.4 8.8 5.6 10 5.6C11.2 5.6 12.2 6.4 12.2 7.6C12.2 9 10 9.4 10 11" />
      <circle cx="10" cy="13.8" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SettingsIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="2.8" />
      <path d="M10 2V4.5M10 15.5V18M2 10H4.5M15.5 10H18M4.3 4.3L6.1 6.1M13.9 13.9L15.7 15.7M15.7 4.3L13.9 6.1M6.1 13.9L4.3 15.7" />
    </svg>
  );
}

export function CloseIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M5 5L15 15M15 5L5 15" />
    </svg>
  );
}

export function CrosshairIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="5" />
      <path d="M10 2V5M10 15V18M2 10H5M15 10H18" />
    </svg>
  );
}

export function CheckIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 10.5L8 14.5L16 5.5" />
    </svg>
  );
}

export function LockIcon({ className = 'w-3 h-3' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="4.5" y="9" width="11" height="8" />
      <path d="M6.8 9V6.5C6.8 4.6 8.2 3.2 10 3.2C11.8 3.2 13.2 4.6 13.2 6.5V9" />
    </svg>
  );
}

export function WrenchIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12.5 3.5C14.3 3.5 15.8 4.4 16.5 5.9L13.5 8.9L11.1 6.5L14.1 3.5" />
      <path d="M11 8L4 15L5 16L12 9" />
    </svg>
  );
}

export function PowerIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M10 3V9.5" />
      <path d="M6.2 5.8C4.4 7.1 3.5 9.2 4 11.4C4.6 14.1 7.1 16 10 16C12.9 16 15.4 14.1 16 11.4C16.5 9.2 15.6 7.1 13.8 5.8" />
    </svg>
  );
}

export function TrashIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3.5 5.5H16.5M7.5 5.5V3.5H12.5V5.5M5.5 5.5L6.5 17H13.5L14.5 5.5" />
    </svg>
  );
}

export function UpgradeIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M10 16V4.5M5.5 9L10 4.5L14.5 9" />
      <path d="M4.5 17H15.5" />
    </svg>
  );
}

export function IndustryIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M2.5 17V9.5L8 12.5V8.5L13.5 11.5V4H17V17H2.5Z" />
    </svg>
  );
}

export function ShieldIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M10 2.5L16.5 5.5V10.5C16.5 14 13.7 16.5 10 18C6.3 16.5 3.5 14 3.5 10.5V5.5L10 2.5Z" />
    </svg>
  );
}

export function WarnIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="10,2.5 18,16.5 2,16.5" />
      <path d="M10 7.5V11.5" />
      <circle cx="10" cy="14" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function InfoIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <polygon points="10,2 18,10 10,18 2,10" />
      <path d="M10 9V13.5" />
      <circle cx="10" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ChevronRightIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M7.5 4.5L13 10L7.5 15.5" />
    </svg>
  );
}

export function ChevronDownIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4.5 7.5L10 13L15.5 7.5" />
    </svg>
  );
}

export function ChevronUpIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4.5 12.5L10 7L15.5 12.5" />
    </svg>
  );
}

export function ChainIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="2.5" y="7" width="6.5" height="6" />
      <rect x="11" y="7" width="6.5" height="6" />
      <path d="M8.5 10H11.5" />
    </svg>
  );
}

export function ClockIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 5.5V10.5L13.5 12" />
    </svg>
  );
}

export function SaveIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3.5 3.5H14L16.5 6V16.5H3.5V3.5Z" />
      <rect x="6.5" y="10.5" width="7" height="6" />
      <path d="M6.5 3.5V7H12V3.5" />
    </svg>
  );
}

export function CopyIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <rect x="6.5" y="6.5" width="10" height="10" />
      <path d="M13.5 6.5V3.5H3.5V13.5H6.5" />
    </svg>
  );
}

export function UploadIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M10 13V4M6 8L10 4L14 8" />
      <path d="M3.5 13V16.5H16.5V13" />
    </svg>
  );
}

export function ResetIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 10A6 6 0 1 1 6 14.5" />
      <path d="M4 6V10H8" />
    </svg>
  );
}

export function TrendUpIcon({ className = 'w-3 h-3' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3 14L8.5 8.5L11.5 11.5L17 6" />
      <path d="M12.5 6H17V10.5" />
    </svg>
  );
}

export function TrendDownIcon({ className = 'w-3 h-3' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3 6L8.5 11.5L11.5 8.5L17 14" />
      <path d="M12.5 14H17V9.5" />
    </svg>
  );
}

export function ZoomInIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13 13L17 17M9 6.5V11.5M6.5 9H11.5" />
    </svg>
  );
}

export function ZoomOutIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13 13L17 17M6.5 9H11.5" />
    </svg>
  );
}

export function RadioIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="2" fill="currentColor" stroke="none" />
      <path d="M6.2 6.2C4.1 8.3 4.1 11.7 6.2 13.8M13.8 6.2C15.9 8.3 15.9 11.7 13.8 13.8" />
      <path d="M3.4 3.4C-0.2 7 -0.2 13 3.4 16.6M16.6 3.4C20.2 7 20.2 13 16.6 16.6" />
    </svg>
  );
}

export function EyeIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M2 10C4.2 6 7 4.2 10 4.2C13 4.2 15.8 6 18 10C15.8 14 13 15.8 10 15.8C7 15.8 4.2 14 2 10Z" />
      <circle cx="10" cy="10" r="2.4" />
    </svg>
  );
}

export function JournalIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M3.5 3.5H10V16.5H3.5V3.5Z" />
      <path d="M10 3.5H16.5V16.5H10" />
      <path d="M5.8 7H8M5.8 10H8M12 7H14.2M12 10H14.2" />
    </svg>
  );
}

export function RadarIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="4" />
      <path d="M10 10L15.2 4.8" />
    </svg>
  );
}
