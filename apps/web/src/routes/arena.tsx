import { createFileRoute } from '@tanstack/react-router'
import { ArenaScreen } from '#/features/arena/ArenaScreen'
import { AppIdentity } from '#/generated/app'
import { strings } from '#/generated/strings'

export const Route = createFileRoute('/arena')({
  head: () => ({ meta: [{ title: `${strings.arenaTitle} · ${AppIdentity.name}` }] }),
  component: ArenaScreen,
})
