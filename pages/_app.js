import "../styles/global.css"
import Head from 'next/head'
import { Inter, Instrument_Serif } from 'next/font/google'

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif', display: 'swap' })

export default function App({ Component, pageProps }) {
    return (
        <>
            <Head>
                <meta name="viewport" content="width=device-width, initial-scale=1" />
            </Head>
            <style jsx global>{`
                :root {
                    --font-sans: ${sans.style.fontFamily};
                    --font-serif: ${serif.style.fontFamily};
                }
            `}</style>
            <Component {...pageProps} />
        </>
    )
}
