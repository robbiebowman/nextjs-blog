import Head from 'next/head'
import Link from 'next/link'
import { SpeedInsights } from "@vercel/speed-insights/next"
import React, { useState } from 'react'
import { createGlobalStyle } from "styled-components"
import { config, dom } from "@fortawesome/fontawesome-svg-core"
import styles from './layout.module.css'

config.autoAddCss = false;
const GlobalStyles = createGlobalStyle`
    ${dom.css()}
`;

const name = 'Robbie Bowman'
export const siteTitle = 'Robbie Bowman'

const emailPortionA = 'robbiebo'
const emailPortionB = 'wman'
const emailPortionC = '@gmail.com'

function EmailLink() {
    const [showEmail, setShowEmail] = useState(false)
    if (showEmail) {
        const address = `${emailPortionA}${emailPortionB}${emailPortionC}`
        return <a href={`mailto:${address}`}>{address}</a>
    }
    return (
        <button type="button" className={styles.linkButton} onClick={() => setShowEmail(true)}>
            Email
        </button>
    )
}

export default function Layout({ children, home }) {
    return (
        <div className={styles.shell}>
            <Head>
                <link rel="icon" href="/images/favicon.ico" />
                <meta property="og:image" content="/images/social-preview.png" />
                <meta name="og:title" content={siteTitle} />
                <meta name="twitter:card" content="summary_large_image" />
            </Head>
            <SpeedInsights />
            <GlobalStyles />

            <header className={home ? `${styles.header} ${styles.overlay}` : styles.header}>
                <div className={styles.bar}>
                    <Link href="/" className={styles.wordmark}>{name}</Link>
                    <nav className={styles.nav} aria-label="Main">
                        <Link href="/#work">Work</Link>
                        <Link href="/#games">Games</Link>
                        <a href="https://github.com/robbiebowman/">GitHub</a>
                    </nav>
                </div>
            </header>

            <main className={home ? styles.homeMain : styles.pageMain}>{children}</main>

            <footer className={home ? `${styles.footer} ${styles.glassFooter}` : styles.footer}>
                <div className={styles.bar}>
                    <span className={styles.muted}>I write code for fun. It's also my job.</span>
                    <nav className={styles.footerLinks} aria-label="Contact">
                        <EmailLink />
                        <a href="https://github.com/robbiebowman/">GitHub</a>
                        <a href="https://www.linkedin.com/in/robbie-bowman/">LinkedIn</a>
                        <a href="https://www.instagram.com/robbiebowman/">Instagram</a>
                    </nav>
                </div>
            </footer>
        </div>
    )
}
