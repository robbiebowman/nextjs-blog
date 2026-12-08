import Link from 'next/link'
import styles from './game-selector.module.css'

function GameSelector({ tabs, selectedTitle }) {

    return (<div className={styles.gametypeBox}>
        {tabs.map((t, i) => {
            return <span key={i} className={selectedTitle == t.title ? styles.selectedTab : styles.unselectedTab}>
                <Link href={t.link}>{t.title}</Link>
            </span>
        })}</div>)


}

export function ChessGameSelector({
    selectedTitle
}) {
    return GameSelector({
        tabs: [{ title: "Practice", link: "/chess" }, { title: "Daily", link: "/chess/daily" }, { title: "Storm", link: "/chess/storm" }],
        selectedTitle
    })
}

export function WordleGameSelector({
    selectedTitle
}) {
    return GameSelector({
        tabs: [
            { title: "Solver", link: "/wordle" },
            { title: "One Shot", link: "/one-shot-wordle" },
        ],
        selectedTitle
    })
}

export function CrosswordGameSelector({
    selectedTitle
}) {
    return GameSelector({
        tabs: [
            { title: "Daily", link: "/crossword/daily" },
            { title: "Creator", link: "/crossword/creator" },
        ],
        selectedTitle
    })
}

export function TwentyQuestionsSelector({
    selectedTitle
}) {
    return GameSelector({
        tabs: [
            { title: "Daily", link: "/twenty-questions" },
            { title: "Unlimited", link: "/twenty-questions/unlimited" },
        ],
        selectedTitle
    })
}
