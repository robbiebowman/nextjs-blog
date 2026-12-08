import Head from 'next/head'
import Layout from '../components/layout'
import { TwentyQuestionsSelector } from '../components/game-selector/game-selector'
import TwentyQuestions from '../components/twenty-questions/twenty-questions'

export default function TwentyQuestionsDailyPage() {
  return (
    <Layout>
      <Head>
        <title>Twenty Questions</title>
        <meta name="description" content="Something new every day. Can you work out what it is in twenty yes-or-no questions?" />
      </Head>
      <TwentyQuestionsSelector selectedTitle="Daily" />
      <TwentyQuestions mode="daily" />
    </Layout>
  )
}
