import { ProductCategory } from '../types/store';
import { OptimizedImage } from './OptimizedImage';

interface HardwareIllustrationProps {
  category: ProductCategory;
  brand?: string;
  className?: string;
}

const CATEGORY_REAL_PHOTO: Record<ProductCategory, string> = {
  Laptops: '/assets/images/asus-vivobook.jpg',
  Accessories: '/assets/images/wireless-mouse.jpg',
  'Desktop & Components': '/assets/images/amd-ryzen.jpg',
  'Computer Accessories': '/assets/images/wireless-mouse.jpg',
  'Laptop Accessories': '/assets/images/laptop-cooler.jpg',
  Networking: '/assets/images/wifi-router.jpg',
  Storage: '/assets/images/samsung-nvme.jpg',
  Other: '/assets/images/ups-backup.jpg',
};

export function HardwareIllustration({
  category,
  brand,
  className = 'w-full h-full object-contain',
}: HardwareIllustrationProps) {
  const src = CATEGORY_REAL_PHOTO[category] ?? '/assets/images/asus-vivobook.jpg';
  const alt = brand ? `${brand} ${category}` : category;

  return (
    <OptimizedImage
      src={src}
      alt={alt}
      className={className}
      wrapperClassName="relative w-full h-full flex items-center justify-center overflow-hidden"
    />
  );
}
