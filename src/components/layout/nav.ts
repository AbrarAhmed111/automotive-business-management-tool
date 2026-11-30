import {
  LayoutDashboard,
  CarFront,
  Container,
  ShoppingCart,
  Receipt,
  ArrowLeftRight,
  BadgeDollarSign,
  Wallet,
  Users,
  Truck,
  TriangleAlert,
  FileBarChart,
  Upload,
  Settings,
  History,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: 'attention' }
export type NavGroup = { label: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { label: 'Overview', items: [{ href: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Inventory',
    items: [
      { href: '/vehicles', label: 'Vehicles', icon: CarFront },
      { href: '/containers', label: 'Containers', icon: Container },
      { href: '/purchases', label: 'Purchases', icon: ShoppingCart },
    ],
  },
  {
    label: 'Money',
    items: [
      { href: '/expenses', label: 'Expenses', icon: Receipt },
      { href: '/investments', label: 'Investment & JPY', icon: ArrowLeftRight },
      { href: '/sales', label: 'Sales', icon: BadgeDollarSign },
      { href: '/payments', label: 'Payments', icon: Wallet },
    ],
  },
  {
    label: 'People',
    items: [
      { href: '/buyers', label: 'Buyers', icon: Users },
      { href: '/suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    label: 'Insights',
    items: [
      { href: '/needs-attention', label: 'Needs attention', icon: TriangleAlert, badge: 'attention' },
      { href: '/reports', label: 'Reports', icon: FileBarChart },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/import', label: 'Import Excel', icon: Upload },
      { href: '/settings', label: 'Settings', icon: Settings },
      { href: '/audit-log', label: 'Audit log', icon: History },
    ],
  },
]

export const ALL_NAV = NAV.flatMap(g => g.items)

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/')
}
