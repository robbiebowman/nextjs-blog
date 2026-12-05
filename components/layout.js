import Head from 'next/head'
import Link from 'next/link'
import { SpeedInsights } from "@vercel/speed-insights/next"
import React, { useEffect, useState } from 'react'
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

function ThemeToggle() {
    const [theme, setTheme] = useState(null)

    useEffect(() => {
        setTheme(document.documentElement.dataset.theme || 'day')
    }, [])

    const toggle = () => {
        const next = theme === 'night' ? 'day' : 'night'
        document.documentElement.dataset.theme = next
        try { localStorage.setItem('theme', next) } catch (e) {}
        setTheme(next)
    }

    const night = theme === 'night'
    return (
        <button
            type="button"
            className={styles.themeToggle}
            onClick={toggle}
            aria-label={night ? 'Switch to day' : 'Switch to night'}
            title={night ? 'Day' : 'Night'}
        >
            {night ? (
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <circle cx="12" cy="12" r="4.2" />
                    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
                </svg>
            ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
                </svg>
            )}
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
                        <ThemeToggle />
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
