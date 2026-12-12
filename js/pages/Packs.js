
import { fetchList } from '../content.js';
import { score } from '../score.js';

export default {
    template: `
        <main class="page-packs">
            <div class="packs-shell">
                <div class="packs-content">
                    <div class="packs-header">
                        <h1>Challenge Packs</h1>
                        <p>Explore TSCL challenge packs!</p>
                    </div>

                    <div v-if="errors.length" class="packs-errors">
                        <p v-for="error in errors">{{ error }}</p>
                    </div>

                    <div v-if="loading" class="packs-message">
                        Loading packs...
                    </div>

                    <div v-else-if="packs.length === 0" class="packs-message">
                        No packs available.
                    </div>

                    <section
                        v-for="pack in packs"
                        :key="pack.id"
                        class="pack-card"
                    >
                        <button
                            class="pack-toggle"
                            @click="togglePack(pack.id)"
                            :aria-expanded="expandedPack === pack.id"
                            :style="pack.gradient ? { background: pack.gradient } : {}"
                        >
                            <img
                                v-if="pack.thumbnail"
                                class="pack-thumbnail"
                                :src="pack.thumbnail"
                                :alt="pack.name"
                            />

                            <div class="pack-heading">
                                <h2>{{ pack.name }}</h2>
                                <div class="pack-meta">
                                    <span v-if="pack.difficulty">
                                        {{ pack.difficulty }}
                                    </span>
                                    <span>{{ pack.levels.length }} levels</span>
                                    <span>{{ completionPointsFor(pack).toFixed(2) }} points</span>
                                </div>
                            </div>

                            <span class="pack-chevron">
                                {{ expandedPack === pack.id ? '−' : '+' }}
                            </span>
                        </button>

                        <Transition name="pack-expand">
                            <div
                                v-if="expandedPack === pack.id"
                                class="pack-levels-wrapper"
                            >
                                <div class="pack-levels">
                                    <div
                                        v-if="pack.levels.length === 0"
                                        class="pack-empty"
                                    >
                                        No levels in this pack yet.
                                    </div>

                                    <div
                                        v-for="(level, index) in pack.levels"
                                        :key="level.id || level.name || index"
                                        class="pack-level"
                                    >
                                        <span class="pack-rank">
                                            {{ placementFor(level) }}
                                        </span>

                                        <div class="pack-level-info">
                                            <strong>{{ level.name }}</strong>
                                            <span v-if="level.creator">
                                                {{ level.creator }}
                                            </span>
                                            <span v-if="level.id">
                                                ID: {{ level.id }}
                                            </span>
                                        </div>

                                        <span class="pack-points">
                                            {{ levelPointsFor(level).toFixed(2) }} pts
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </Transition>
                    </section>
                </div>
            </div>

            <div class="packs-meta-container">
                <div class="packs-meta">
                    <p><b>Packs heavily inspired by Old AREDL and the Layout List</b></p>
                    <br>
                    <hr>
                    <br>
                    <h3>About Packs</h3>
                    <br>
                    <p>
                        Packs are a set of challenges chosen by TSCL staff that share common aspects like difficulty or theming
                        with the exception joke packs.
                    </p>
                    <br><br>
                    <p>
                        If you beat all the levels in a <b>pack</b> it'll be displayed in your leaderboard profile, along with
                        the 20% bonus based on the combined point earnings of the challenges in the <b>pack</b>.
                        Packs display the <b>total</b> amount of points, including the bonus.
                    </p>
                    <br><br>
                    <p>
                        In case of suggestions, please refer to the designated channel in our
                        <b>Discord server</b>.
                    </p>
                    <hr>
                    <br>
                    <h3>Difficulty Tiers</h3>
                    <br>
                    <p>
                        Sapphire = Packs with at least two (2) levels from the top 15.
                        <br><br>
                        Atrax = Packs with at least two (2) levels from top 15-30 range.
                        <br><br>
                        Goliath = Packs with at least two (2) levels from top 30-50 range.
                        <br><br>
                        Orbweaver = Packs with at least (2) levels from top 50-90 range.
                        <br><br>
                        Jumper = Packs with at least (2) levels from top 90-150 range.
                    </p>
                </div>
            </div>
        </main>
    `,

    data: () => ({
        packs: [],
        loading: true,
        expandedPack: null,
        errors: [],
        placements: {},
        levelPoints: {},
    }),

    async mounted() {
        try {
            const list = await fetchList();

            if (!Array.isArray(list)) {
                throw new Error('Could not load the level list.');
            }

            this.placements = {};
            this.levelPoints = {};

            list.forEach(([level], index) => {
                if (!level) return;

                const id = String(level.id);
                const rank = index + 1;

                this.placements[id] = rank;

                this.levelPoints[id] = score(
                    rank,
                    100,
                    level.percentToQualify
                );
            });

            const response = await fetch('/data/packs/_packs.json');

            if (!response.ok) {
                throw new Error('Could not load the packs index.');
            }

            const packIds = await response.json();

            if (!Array.isArray(packIds)) {
                throw new Error('Invalid packs index format.');
            }

            const results = await Promise.all(
                packIds.map(async (id) => {
                    try {
                        const packResponse = await fetch(
                            `/data/packs/${encodeURIComponent(id)}.json`
                        );

                        if (!packResponse.ok) {
                            throw new Error('File not found.');
                        }

                        const pack = await packResponse.json();

                        return {
                            pack: {
                                ...pack,
                                id,
                                levels: Array.isArray(pack.levels)
                                    ? pack.levels
                                    : [],
                            },
                            error: null,
                        };
                    } catch (error) {
                        console.error(`Failed to load pack: ${id}`, error);

                        return {
                            pack: null,
                            error: `Failed to load ${id}.json`,
                        };
                    }
                })
            );

            this.packs = results
                .filter(result => result.pack)
                .map(result => result.pack);

            this.errors = results
                .filter(result => result.error)
                .map(result => result.error);

        } catch (error) {
            console.error('Packs loading error:', error);
            this.errors = [
                'Failed to load packs. Check the packs data files.',
            ];
        } finally {
            this.loading = false;
        }
    },

    methods: {
        togglePack(id) {
            this.expandedPack =
                this.expandedPack === id ? null : id;
        },

        levelPointsFor(level) {
            return this.levelPoints[String(level.id)] || 0;
        },

        pointsFor(pack) {
            return pack.levels.reduce(
                (total, level) => total + this.levelPointsFor(level),
                0
            );
        },

        bonusFor(pack) {
            return this.pointsFor(pack) * 0.20;
        },

        completionPointsFor(pack) {
            return this.pointsFor(pack) + this.bonusFor(pack);
        },

        placementFor(level) {
            const placement = this.placements[String(level.id)];
            return placement ? `#${placement}` : '—';
        },
    },
};
