import Head from 'next/head'
import Layout from '../../components/layout'
import { TwentyQuestionsSelector } from '../../components/game-selector/game-selector'
import WatchAI from '../../components/twenty-questions/watch'

export default function TwentyQuestionsWatchPage() {
  return (
    <Layout>
      <Head>
        <title>Twenty Questions · Watch an AI play</title>
        <meta name="robots" content="noindex" />
      </Head>
      <TwentyQuestionsSelector />
      <WatchAI />
    </Layout>
  )
}
