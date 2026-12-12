
import { round, score } from './score.js';

/**
 * Path to directory containing `_list.json` and all levels
 */
const dir = '/data';

export async function fetchList() {
    const listResult = await fetch(`${dir}/_list.json`);
    try {
        const list = await listResult.json();
        return await Promise.all(
            list.map(async (path, rank) => {
                const levelResult = await fetch(`${dir}/${path}.json`);
                try {
                    const level = await levelResult.json();
                    return [
                        {
                            ...level,
                            path,
                            records: level.records.sort(
                                (a, b) => b.percent - a.percent,
                            ),
                        },
                        null,
                    ];
                } catch {
                    console.error(`Failed to load level #${rank + 1} ${path}.`);
                    return [null, path];
                }
            }),
        );
    } catch {
        console.error(`Failed to load list.`);
        return null;
    }
}

export async function fetchEditors() {
    try {
        const editorsResults = await fetch(`${dir}/_editors.json`);
        const editors = await editorsResults.json();
        return editors;
    } catch {
        return null;
    }
}

export async function fetchLeaderboard() {
    const list = await fetchList();

    if (!list) {
        return [[], ['_list.json']];
    }

    const scoreMap = {};
    const errs = [];

    list.forEach(([level, err], rank) => {
        if (err) {
            errs.push(err);
            return;
        }

        // Verification
        const verifier = Object.keys(scoreMap).find(
            (u) => u.toLowerCase() === level.verifier.toLowerCase(),
        ) || level.verifier;

        scoreMap[verifier] ??= {
            verified: [],
            completed: [],
            progressed: [],
            packsCompleted: [],
        };

        const { verified } = scoreMap[verifier];

        verified.push({
            rank: rank + 1,
            level: level.name,
            score: score(rank + 1, 100, level.percentToQualify),
            link: level.verification,
        });

        // Records
        level.records.forEach((record) => {
            const user = Object.keys(scoreMap).find(
                (u) => u.toLowerCase() === record.user.toLowerCase(),
            ) || record.user;

            scoreMap[user] ??= {
                verified: [],
                completed: [],
                progressed: [],
                packsCompleted: [],
            };

            const { completed, progressed } = scoreMap[user];

            if (record.percent === 100) {
                completed.push({
                    rank: rank + 1,
                    level: level.name,
                    score: score(rank + 1, 100, level.percentToQualify),
                    link: record.link,
                });
                return;
            }

            progressed.push({
                rank: rank + 1,
                level: level.name,
                percent: record.percent,
                score: score(rank + 1, record.percent, level.percentToQualify),
                link: record.link,
            });
        });
    });

    // Load packs
    let packs = [];

    try {
        const response = await fetch(`${dir}/packs/_packs.json`);

        if (!response.ok) {
            throw new Error('Could not load packs index.');
        }

        const packIds = await response.json();

        packs = (await Promise.all(
            packIds.map(async (id) => {
                try {
                    const response = await fetch(
                        `${dir}/packs/${encodeURIComponent(id)}.json`
                    );

                    if (!response.ok) {
                        throw new Error('Pack file not found.');
                    }

                    return {
                        ...(await response.json()),
                        id,
                    };
                } catch (error) {
                    console.error(`Failed to load pack: ${id}`, error);
                    return null;
                }
            })
        )).filter(Boolean);

    } catch (error) {
        console.error('Failed to load packs:', error);
    }

    // Match pack levels with actual levels in the list
    const levelsById = new Map(
        list
            .filter(([level]) => level)
            .map(([level], index) => [
                String(level.id),
                {
                    ...level,
                    rank: index + 1,
                },
            ])
    );

    // Check completed packs for each player
    Object.entries(scoreMap).forEach(([user, scores]) => {
        scores.packsCompleted = packs
            .filter((pack) => {
                const packLevels = Array.isArray(pack.levels)
                    ? pack.levels
                    : [];

                return packLevels.length > 0 && packLevels.every((packLevel) => {
                    const level = levelsById.get(String(packLevel.id));

                    if (!level) {
                        return false;
                    }

                    const levelName = level.name.toLowerCase();

                    return (
                        scores.completed.some(
                            (entry) => entry.level.toLowerCase() === levelName
                        ) ||
                        scores.verified.some(
                            (entry) => entry.level.toLowerCase() === levelName
                        )
                    );
                });
            })
            .map((pack) => {
                // Calculate points using each level's current list placement
                const basePoints = pack.levels.reduce(
                    (total, packLevel) => {
                        const level = levelsById.get(String(packLevel.id));

                        if (!level) {
                            return total;
                        }

                        const currentPoints = score(
                            level.rank,
                            100,
                            level.percentToQualify
                        );

                        return total + currentPoints;
                    },
                    0
                );

                return {
                    id: pack.id,
                    name: pack.name || pack.id,
                    bonus: round(basePoints * 0.20),
                };
            });
    });

    // Wrap in extra Object containing the user and total score
    const res = Object.entries(scoreMap).map(([user, scores]) => {
        const { verified, completed, progressed, packsCompleted } = scores;

        const levelTotal = [verified, completed, progressed]
            .flat()
            .reduce((prev, cur) => prev + cur.score, 0);

        const packBonus = packsCompleted.reduce(
            (prev, pack) => prev + pack.bonus,
            0
        );

        const total = levelTotal + packBonus;

        return {
            user,
            total: round(total),
            ...scores,
        };
    });

    // Sort by total score
    return [res.sort((a, b) => b.total - a.total), errs];
}
