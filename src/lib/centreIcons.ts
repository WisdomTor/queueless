import React from 'react';
import {
  Utensils,
  Stethoscope,
  Laptop,
  BookOpen,
  Building2,
  Briefcase,
  CreditCard,
  HelpCircle,
} from 'lucide-react';
import { CentreIconKey } from '../lib/queue';

export const CENTRE_ICON_OPTIONS: {
  key: CentreIconKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'utensils', label: 'Cafeteria', Icon: Utensils },
  { key: 'stethoscope', label: 'Clinic', Icon: Stethoscope },
  { key: 'laptop', label: 'ICT / Tech', Icon: Laptop },
  { key: 'book', label: 'Library', Icon: BookOpen },
  { key: 'building', label: 'Admin Office', Icon: Building2 },
  { key: 'briefcase', label: 'Career / Advising', Icon: Briefcase },
  { key: 'credit-card', label: 'Bursar / Finance', Icon: CreditCard },
  { key: 'help-circle', label: 'Student Helpdesk', Icon: HelpCircle },
];

export function getCentreIcon(
  iconKey?: CentreIconKey
): React.ComponentType<{ className?: string }> {
  const found = CENTRE_ICON_OPTIONS.find((item) => item.key === iconKey);
  return found ? found.Icon : Building2;
}
