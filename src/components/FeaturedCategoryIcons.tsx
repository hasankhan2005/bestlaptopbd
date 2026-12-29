import {
  BatteryCharging,
  Cpu,
  Flashlight,
  HardDrive,
  Headphones,
  Laptop,
  Mouse,
  Package,
  PlugZap,
  Smartphone,
  Tablet,
  Tv,
  Watch,
  Webcam,
  Wifi,
  Zap,
} from 'lucide-react';
import { FeaturedIconKey } from '../types/store';

function AcOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="9" rx="2" />
      <path d="M6 11h12" />
      <path d="M17 8h1" />
      <path d="M7 17c-.5 1-.5 2 0 3" />
      <path d="M12 17c-.5 1-.5 2 0 3" />
      <path d="M17 17c-.5 1-.5 2 0 3" />
    </svg>
  );
}

function AirFryerOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 4h10a2 2 0 0 1 2 2v11a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2z" />
      <path d="M5 12h14" />
      <circle cx="12" cy="8" r="1.3" />
      <path d="M11 15h2v3h-2z" />
    </svg>
  );
}

function DroneOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5.5" cy="5.5" r="2.5" />
      <circle cx="18.5" cy="5.5" r="2.5" />
      <circle cx="5.5" cy="18.5" r="2.5" />
      <circle cx="18.5" cy="18.5" r="2.5" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M7.5 7.5l2 2M16.5 7.5l-2 2M7.5 16.5l2-2M16.5 16.5l-2-2" />
    </svg>
  );
}

function GimbalOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="3" width="8" height="5" rx="1" />
      <path d="M12 8v4" />
      <path d="M7 11h5a3 3 0 0 1 3 3v1" />
      <rect x="10" y="15" width="4" height="6" rx="1.5" />
    </svg>
  );
}

function FridgeOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="3" width="12" height="18" rx="2" />
      <path d="M6 10h12" />
      <path d="M9 6.5v1.5" />
      <path d="M9 13v3" />
    </svg>
  );
}

function BpMonitorOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="10" height="13" rx="2" />
      <rect x="5.5" y="8.5" width="5" height="4" rx="0.5" />
      <circle cx="8" cy="15.5" r="1" />
      <path d="M13 13h3v-3a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0v-2" />
    </svg>
  );
}

function TrimmerOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h6l-1 4h-4L9 3z" />
      <rect x="9.5" y="7" width="5" height="13" rx="2" />
      <circle cx="12" cy="12" r="1" />
      <path d="M11 16h2" />
    </svg>
  );
}

export const FEATURED_ICON_OPTIONS: { value: FeaturedIconKey; label: string }[] = [
  { value: 'laptop', label: 'Laptop' },
  { value: 'desktop', label: 'Desktop / CPU' },
  { value: 'laptop-acc', label: 'Laptop Accessories' },
  { value: 'comp-acc', label: 'Mouse / Peripherals' },
  { value: 'networking', label: 'Wi-Fi & Router' },
  { value: 'storage', label: 'SSD & Storage' },
  { value: 'ac', label: 'AC' },
  { value: 'power', label: 'Power Station / Battery' },
  { value: 'air-fryer', label: 'Air Fryer' },
  { value: 'drone', label: 'Drone' },
  { value: 'gimbal', label: 'Gimbal' },
  { value: 'tablet', label: 'Tablet PC' },
  { value: 'tv', label: 'TV / Monitor' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'mobile', label: 'Mobile Phone' },
  { value: 'mobile-acc', label: 'Charger / Cable' },
  { value: 'bp-monitor', label: 'BP Monitor' },
  { value: 'wifi-camera', label: 'Wifi Camera' },
  { value: 'trimmer', label: 'Trimmer' },
  { value: 'smart-watch', label: 'Smart Watch' },
  { value: 'earbuds', label: 'Earbuds / Audio' },
  { value: 'torch', label: 'Torch Light' },
  { value: 'other', label: 'General Product' },
];

export function FeaturedCategoryIcon({
  iconKey,
  className = 'w-7 h-7',
}: {
  iconKey: FeaturedIconKey;
  className?: string;
}) {
  switch (iconKey) {
    case 'ac':
      return <AcOutlineIcon />;
    case 'power':
      return <BatteryCharging className={className} strokeWidth={1.5} />;
    case 'air-fryer':
      return <AirFryerOutlineIcon />;
    case 'drone':
      return <DroneOutlineIcon />;
    case 'gimbal':
      return <GimbalOutlineIcon />;
    case 'tablet':
      return <Tablet className={className} strokeWidth={1.5} />;
    case 'tv':
      return <Tv className={className} strokeWidth={1.5} />;
    case 'fridge':
      return <FridgeOutlineIcon />;
    case 'mobile':
      return <Smartphone className={className} strokeWidth={1.5} />;
    case 'mobile-acc':
      return <PlugZap className={className} strokeWidth={1.5} />;
    case 'bp-monitor':
      return <BpMonitorOutlineIcon />;
    case 'wifi-camera':
      return <Webcam className={className} strokeWidth={1.5} />;
    case 'trimmer':
      return <TrimmerOutlineIcon />;
    case 'smart-watch':
      return <Watch className={className} strokeWidth={1.5} />;
    case 'earbuds':
      return <Headphones className={className} strokeWidth={1.5} />;
    case 'torch':
      return <Flashlight className={className} strokeWidth={1.5} />;
    case 'laptop':
      return <Laptop className={className} strokeWidth={1.5} />;
    case 'desktop':
      return <Cpu className={className} strokeWidth={1.5} />;
    case 'laptop-acc':
      return <Zap className={className} strokeWidth={1.5} />;
    case 'comp-acc':
      return <Mouse className={className} strokeWidth={1.5} />;
    case 'networking':
      return <Wifi className={className} strokeWidth={1.5} />;
    case 'storage':
      return <HardDrive className={className} strokeWidth={1.5} />;
    default:
      return <Package className={className} strokeWidth={1.5} />;
  }
}
