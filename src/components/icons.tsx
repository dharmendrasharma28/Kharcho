import {
  Baby, Banknote, Book, Bus, Car, Clapperboard, Coffee, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, House,
  Landmark, Music, PawPrint, Plane, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Tag, Users, Utensils,
  Wifi, Wrench, Zap, type LucideIcon,
} from 'lucide-react'
import { TOPIC_COLORS, type Topic } from '../lib/types'

/** Keys are stored in the database and in backups, so do not rename them. */
export const TOPIC_ICONS: Record<string, [LucideIcon, string]> = {
  tag: [Tag, 'Tag'],
  food: [Utensils, 'Food'],
  coffee: [Coffee, 'Coffee'],
  grocery: [ShoppingCart, 'Grocery'],
  home: [House, 'Home'],
  power: [Zap, 'Electricity'],
  wifi: [Wifi, 'Internet'],
  phone: [Smartphone, 'Phone'],
  bus: [Bus, 'Bus'],
  car: [Car, 'Car'],
  fuel: [Fuel, 'Fuel'],
  plane: [Plane, 'Travel'],
  shopping: [ShoppingBag, 'Shopping'],
  clothes: [Shirt, 'Clothes'],
  medical: [HeartPulse, 'Medical'],
  fitness: [Dumbbell, 'Fitness'],
  beauty: [Sparkles, 'Personal care'],
  movies: [Clapperboard, 'Entertainment'],
  music: [Music, 'Music'],
  education: [GraduationCap, 'Education'],
  book: [Book, 'Books'],
  family: [Users, 'Family'],
  baby: [Baby, 'Children'],
  pets: [PawPrint, 'Pets'],
  gift: [Gift, 'Gifts'],
  repair: [Wrench, 'Repairs'],
  bank: [Landmark, 'Bank and tax'],
  cash: [Banknote, 'Cash'],
}

export const topicColor = (color?: string) =>
  (TOPIC_COLORS as readonly string[]).includes(color ?? '') ? `var(--topic-${color})` : 'var(--muted)'

export function TopicIcon({ topic, size = 40 }: { topic?: Pick<Topic, 'icon' | 'color'>; size?: number }) {
  const [Icon] = TOPIC_ICONS[topic?.icon ?? 'tag'] ?? TOPIC_ICONS.tag!
  const color = topicColor(topic?.color)
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-xl"
      style={{ width: size, height: size, background: `color-mix(in oklab, ${color} 18%, var(--surface))` }}
    >
      <Icon size={size * 0.52} strokeWidth={2.1} style={{ color: `color-mix(in oklab, ${color} 78%, var(--ink))` }} />
    </span>
  )
}
