import { UserRole } from "@prisma/client";

export type WorkspaceNavItem = {
  label: string;
  href: string;
  detail: string;
  allowedRoles: UserRole[];
};

export const workspaceNavItems: WorkspaceNavItem[] = [
  {
    label: "患者工作台",
    href: "/patient",
    detail: "今日量表、阶段自评、治疗确认",
    allowedRoles: [UserRole.PATIENT],
  },
  {
    label: "医生审核",
    href: "/doctor",
    detail: "治疗审核、安全预警、他评量表",
    allowedRoles: [UserRole.CLINICIAN],
  },
  {
    label: "研究管理",
    href: "/research",
    detail: "受试者编码、入组随访、数据导出",
    allowedRoles: [UserRole.RESEARCH_ASSISTANT, UserRole.PROJECT_OWNER, UserRole.PLATFORM_ADMIN],
  },
];

export function getNavItemsForRole(role: UserRole): WorkspaceNavItem[] {
  return workspaceNavItems.filter((item) => item.allowedRoles.includes(role));
}
