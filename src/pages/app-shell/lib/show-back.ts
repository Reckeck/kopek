import { SECTION_TOP_ROUTES } from './nav-sections'

/**
 * The phone top bar owns Back: it shows off a section's top level (its root and the screens of its switch) and
 * nowhere else; pages draw no Back of their own on a phone.
 */
export function showBack(phone: boolean, routeName: unknown): boolean {
  return phone && !SECTION_TOP_ROUTES.some((name) => name === routeName)
}
