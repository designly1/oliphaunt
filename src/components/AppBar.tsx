"use client";

import { useState } from "react";
import { Link } from "nextjs13-progress";
import {
  Button,
  Menu,
  MenuTrigger,
  MenuList,
  MenuItem,
  MenuPopover,
  tokens,
} from "@fluentui/react-components";
import { GiElephantHead } from "react-icons/gi";
import {
  HiOutlineMenu,
  HiOutlineHome,
  HiOutlineUser,
  HiOutlineUsers,
  HiOutlineLogout,
  HiOutlineServer,
} from "react-icons/hi";
import { IconType } from "react-icons";

interface NavMenuItemProps {
  href: string;
  icon: IconType;
  children: React.ReactNode;
}

function NavMenuItem({ href, icon: Icon, children }: NavMenuItemProps) {
  return (
    <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
      <MenuItem
        icon={
          <span
            style={{
              display: "inline-flex",
              width: 20,
              justifyContent: "center",
            }}
          >
            <Icon size={20} />
          </span>
        }
      >
        {children}
      </MenuItem>
    </Link>
  );
}

export function AppBar() {
  const [open, setOpen] = useState(false);

  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 24px",
        background: tokens.colorNeutralBackground1,
        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
        position: "sticky",
        top: 0,
        zIndex: 100,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Link
          href="/app"
          style={{
            textDecoration: "none",
            color: "inherit",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <GiElephantHead
            size={28}
            style={{ color: tokens.colorBrandForeground1 }}
          />
          <span style={{ fontWeight: 600, fontSize: 18 }}>Oliphaunt</span>
        </Link>
      </div>

      <Menu open={open} onOpenChange={(_, data) => setOpen(data.open)}>
        <MenuTrigger>
          <Button
            icon={<HiOutlineMenu size={20} style={{ width: 20 }} />}
            appearance="subtle"
          />
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <NavMenuItem href="/app" icon={HiOutlineHome}>
              Dashboard
            </NavMenuItem>
            <NavMenuItem href="/app/connections" icon={HiOutlineServer}>
              Connections
            </NavMenuItem>
            <NavMenuItem href="/app/users" icon={HiOutlineUsers}>
              Users
            </NavMenuItem>
            <NavMenuItem href="/app/account" icon={HiOutlineUser}>
              Account
            </NavMenuItem>
            <NavMenuItem href="/app/logout" icon={HiOutlineLogout}>
              Logout
            </NavMenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
    </header>
  );
}
