import { actionCollections } from "~/features/actions/sections";
import { editorialSections } from "~/features/editorial/sections";
import { magazineSlug } from "~/features/magazine/routes";
import type {
  NavigationGroup,
  NavigationItem,
  NavigationNode,
} from "~/lib/navigation";

/** A link to an editorial section, using the section's own label and path. */
const sectionLink = (
  collection: keyof typeof editorialSections,
): NavigationItem => ({
  label: editorialSections[collection].label,
  href: editorialSections[collection].path,
});

/** What AKSC does: its campaigns, statements, conferences, and programs. */
export const actionsNavigation = {
  label: "Actions",
  href: "/actions",
  children: actionCollections.map(sectionLink),
} as const satisfies NavigationGroup;

/** About AKSC: who it is, how it is run, and how to reach or support it. */
export const organizationNavigation = {
  label: "Organization",
  href: "/organization",
  overviewLabel: "About AKSC",
  children: [
    {
      label: "Contact",
      href: "/contact",
    },
    {
      label: "Constitution",
      href: "/organization/constitution",
    },
    {
      label: "General Body",
      href: "/organization/general-body",
    },
    {
      label: "Donate",
      href: "/donate",
    },
  ],
} as const satisfies NavigationGroup;

/** Material for readers to learn from and share. */
export const resourcesNavigation = {
  label: "Resources",
  href: "/resources",
  children: [
    sectionLink("newsletters"),
    {
      label: "Comics",
      href: "/comics",
    },
    {
      label: "Anti-caste Toolkit",
      href: "/anti-caste-toolkit",
    },
    {
      label: "Magazine",
      href: `/${magazineSlug}`,
    },
  ],
} as const satisfies NavigationGroup;

export const primaryNavigation = [
  actionsNavigation,
  {
    label: "Testimonies",
    href: "/testimonies-of-practice-of-caste-in-the-usa",
  },
  sectionLink("articles"),
  sectionLink("bookReadings"),
  resourcesNavigation,
  organizationNavigation,
] as const satisfies readonly NavigationNode[];

/** The call to action shown on every page. */
export const joinNavigation = {
  label: "Join AKSC",
  href: "/join",
} as const satisfies NavigationItem;

/** The helpline, shown in the strip above the header. */
export const helplineNavigation = {
  label: "Anti-Caste Helpline",
  href: "/helpline",
} as const satisfies NavigationItem;
