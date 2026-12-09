import Head from 'next/head'
import Layout from '../../components/layout'
import { TwentyQuestionsSelector } from '../../components/game-selector/game-selector'
import TwentyQuestions from '../../components/twenty-questions/twenty-questions'

export default function TwentyQuestionsUnlimitedPage() {
  return (
    <Layout>
      <Head>
        <title>Twenty Questions · Unlimited</title>
        <meta name="description" content="Can you work out what it is in twenty yes-or-no questions?" />
      </Head>
      <TwentyQuestionsSelector selectedTitle="Unlimited" />
      <TwentyQuestions mode="unlimited" />
    </Layout>
  )
}
