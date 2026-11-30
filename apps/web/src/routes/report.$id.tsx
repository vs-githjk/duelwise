import { createFileRoute, notFound } from '@tanstack/react-router'
import { getReportPage } from '../server/report-fns'
import { ReportPageView } from '../report/ReportPage'
import { reportHeadMeta } from '../report/report-meta'

export const Route = createFileRoute('/report/$id')({
  loader: async ({ params }) => {
    const page = await getReportPage({ data: { id: params.id } })
    if (!page) throw notFound()
    return page
  },
  // Link previews: only a report meant to be shared gets a share image; the rest say nothing about the match (see report-meta.ts).
  head: ({ loaderData }) => ({ meta: reportHeadMeta(loaderData) }),
  component: Page,
})

function Page() {
  return <ReportPageView page={Route.useLoaderData()} />
}
