/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Outlet } from "react-router";
import { isNew } from "../../design/mode";
import { useT } from "../../i18n";
import { AppHeader, BreadcrumbLink, Breadcrumbs, ContentWrapper, Header } from "../../plane";
import { Inbox } from "../../ui/icons";

function WaitingHeader() {
  const t = useT();
  return (
    <Header>
      <Header.LeftItem>
        <Breadcrumbs>
          <Breadcrumbs.Item component={<BreadcrumbLink label={t("nav.waiting")} icon={<Inbox className="size-4 text-secondary" />} />} />
        </Breadcrumbs>
      </Header.LeftItem>
    </Header>
  );
}

/** Con el diseño nuevo la banda ya dice dónde está y tiene el botón del menú: el encabezado repetiría el título. */
export default function WaitingLayout() {
  return (
    <>
      {!isNew && <AppHeader header={<WaitingHeader />} />}
      <ContentWrapper>
        <Outlet />
      </ContentWrapper>
    </>
  );
}
