package de.bannerfall.world;

import de.bannerfall.npc.NpcBalanceSettings.Difficulty;
import de.bannerfall.npc.NpcDifficulty;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;
import java.util.function.BiFunction;
import java.util.function.Function;

/**
 * What a {@link SeedCode} holds besides the seed: a number, a frozen default and a form for every
 * world setting except the name and the invite code. Codes that people have saved depend on this
 * table:
 *
 * <ul>
 *   <li>a number and a default <b>never change</b>, even when the game's own default does; a code
 *       holds only what differs from here
 *   <li>a new setting gets the next free number and, as its default, what worlds did before it
 *   <li>a new constant of an enum goes to the end of its list
 *   <li>a setting that is taken out of the game leaves its number unused
 * </ul>
 */
final class SeedCodeFields {

    private static final int ZEROS = 1000;

    private SeedCodeFields() {}

    static void write(SeedCode code, SeedCodeBits.Writer bits) {
        int last = 0;
        for (Field<?> field : ALL) {
            if (field.differs(code)) {
                bits.number(field.number - last - 1, 0);
                field.write(code, bits);
                last = field.number;
            }
        }
    }

    static SeedCode read(int version, long seed, SeedCodeBits.Reader bits) {
        Draft draft = new Draft();
        Map<Integer, Field<?>> byNumber = new HashMap<>();
        for (Field<?> field : ALL) {
            field.setDefault(draft);
            byNumber.put(field.number, field);
        }
        long number = 0;
        while (!bits.atEnd()) {
            number += bits.number(0) + 1;
            Field<?> field = number > Integer.MAX_VALUE ? null : byNumber.get((int) number);
            if (field == null) {
                throw SeedCode.newer();
            }
            field.read(bits, draft);
        }
        return new SeedCode(version, seed, draft.settings(), draft.blitzMinutes);
    }

    /**
     * @param form how a value that differs from the default is written
     */
    record Field<T>(
            int number,
            String name,
            T byDefault,
            Form<T> form,
            Function<SeedCode, T> get,
            BiConsumer<Draft, T> set) {

        private boolean differs(SeedCode code) {
            return !get.apply(code).equals(byDefault);
        }

        private void write(SeedCode code, SeedCodeBits.Writer bits) {
            form.write.accept(get.apply(code), bits);
        }

        private void read(SeedCodeBits.Reader bits, Draft draft) {
            set.accept(draft, form.read.apply(bits, byDefault));
        }

        private void setDefault(Draft draft) {
            set.accept(draft, byDefault);
        }
    }

    /**
     * @param read the value from the bits and the default
     */
    private record Form<T>(
            BiConsumer<T, SeedCodeBits.Writer> write, BiFunction<SeedCodeBits.Reader, T, T> read) {}

    /** The code while it is read. */
    private static final class Draft {

        private final WorldSettings.Builder settings = WorldSettings.builder();
        private final Map<String, Object> custom = new HashMap<>();
        private int blitzMinutes;

        private WorldSettings settings() {
            WorldSettings read = settings.build();
            if (read.npcDifficulty() != NpcDifficulty.CUSTOM) {
                return read;
            }
            Difficulty values = difficulty(custom);
            // the settings request checks its own values, these go straight into the world
            if (!values.problems("custom").isEmpty()) {
                throw SeedCode.invalid();
            }
            return read.toBuilder().npcCustom(values).build();
        }
    }

    private static Difficulty difficulty(Map<String, Object> values) {
        return new Difficulty(
                (Double) values.get("productionFactor"),
                (Double) values.get("boostBelow"),
                (Double) values.get("boostFactor"),
                (Double) values.get("leadMargin"),
                (Integer) values.get("attacksPerPlayerPerDay"),
                (Integer) values.get("attacksPerHumanPerDay"),
                (Boolean) values.get("quietHours"),
                (Boolean) values.get("spareLastVillage"),
                (String) values.get("buildQuietFrom"),
                (String) values.get("buildQuietTo"),
                (Double) values.get("farmLootShare"),
                (Boolean) values.get("farmRest"));
    }

    // ---- the forms ----

    /** A flag that is there is the other way round than its default. */
    private static final Form<Boolean> FLAG =
            new Form<>((value, bits) -> {}, (bits, byDefault) -> !byDefault);

    private static final Form<Integer> WHOLE =
            new Form<>(
                    (value, bits) -> bits.number(value, 3),
                    (bits, byDefault) -> toInt(bits.number(3)));

    private static final Form<Integer> FIVE_MINUTES =
            new Form<>(
                    (value, bits) -> bits.number(value / 5, 3),
                    (bits, byDefault) -> toInt(5 * (bits.number(3) & Integer.MAX_VALUE)));

    /** "23:00", as minutes of the day. */
    private static final Form<String> TIME =
            new Form<>(
                    (value, bits) ->
                            bits.number(
                                    60L * Integer.parseInt(value.substring(0, 2))
                                            + Integer.parseInt(value.substring(3)),
                                    3),
                    (bits, byDefault) -> {
                        long minutes = bits.number(3);
                        if (minutes >= 24 * 60) {
                            throw SeedCode.invalid();
                        }
                        return "%02d:%02d".formatted(minutes / 60, minutes % 60);
                    });

    /** One to four hours of the day: how many, then each. */
    private static final Form<List<Integer>> HOURS =
            new Form<>(
                    (value, bits) -> {
                        bits.fixed(value.size() - 1, 2);
                        value.forEach(hour -> bits.fixed(hour, 5));
                    },
                    (bits, byDefault) -> {
                        int count = (int) bits.fixed(2) + 1;
                        List<Integer> hours = new ArrayList<>();
                        for (int i = 0; i < count; i++) {
                            int hour = (int) bits.fixed(5);
                            if (hour > 23) {
                                throw SeedCode.invalid();
                            }
                            hours.add(hour);
                        }
                        return List.copyOf(hours);
                    });

    /**
     * The decimal places, then the digits: exactly the number as it is printed. Places from {@link
     * #ZEROS} on are zeros before the point, for numbers too large to write out.
     */
    private static final Form<Double> DECIMAL =
            new Form<>(
                    (value, bits) -> {
                        BigDecimal number = BigDecimal.valueOf(value).stripTrailingZeros();
                        if (number.scale() < 0 && number.scale() > -7) {
                            number = number.setScale(0);
                        }
                        int places = number.scale();
                        bits.number(places >= 0 ? places : ZEROS - places, 0);
                        bits.number(number.unscaledValue().longValueExact(), 3);
                    },
                    (bits, byDefault) -> {
                        long places = bits.number(0);
                        if (places > 2 * ZEROS) {
                            throw SeedCode.invalid();
                        }
                        int scale = (int) (places < ZEROS ? places : ZEROS - places);
                        double value =
                                new BigDecimal(BigInteger.valueOf(bits.number(3)), scale)
                                        .doubleValue();
                        if (!Double.isFinite(value)) { // more zeros than a double holds
                            throw SeedCode.invalid();
                        }
                        return value;
                    });

    /**
     * By number: the settings from 1, the CUSTOM difficulty's values from 101, the rest from 121.
     */
    static final List<Field<?>> ALL =
            List.of(
                    decimal(1, "speed", 1.0, WorldSettings::speed, WorldSettings.Builder::speed),
                    decimal(
                            2,
                            "unitSpeed",
                            1.0,
                            WorldSettings::unitSpeed,
                            WorldSettings.Builder::unitSpeed),
                    whole(
                            3,
                            "mapSize",
                            100,
                            WorldSettings::mapSize,
                            WorldSettings.Builder::mapSize),
                    choice(
                            4,
                            "mapSpread",
                            MapSpread.NORMAL,
                            List.of(
                                    MapSpread.CLOSE,
                                    MapSpread.NORMAL,
                                    MapSpread.WIDE,
                                    MapSpread.VAST),
                            WorldSettings::mapSpread,
                            WorldSettings.Builder::mapSpread),
                    whole(
                            5,
                            "startResources",
                            500,
                            WorldSettings::startResources,
                            WorldSettings.Builder::startResources),
                    decimal(
                            6,
                            "luckRange",
                            0.25,
                            WorldSettings::luckRange,
                            WorldSettings.Builder::luckRange),
                    whole(
                            7,
                            "beginnerProtectionHours",
                            72,
                            WorldSettings::beginnerProtectionHours,
                            WorldSettings.Builder::beginnerProtectionHours),
                    whole(
                            8,
                            "nobleMaxDistance",
                            70,
                            WorldSettings::nobleMaxDistance,
                            WorldSettings.Builder::nobleMaxDistance),
                    decimal(
                            9,
                            "loyaltyRegenPerHour",
                            1.0,
                            WorldSettings::loyaltyRegenPerHour,
                            WorldSettings.Builder::loyaltyRegenPerHour),
                    whole(
                            10,
                            "buildQueueSize",
                            5,
                            WorldSettings::buildQueueSize,
                            WorldSettings.Builder::buildQueueSize),
                    whole(
                            11,
                            "buildQueueMax",
                            10,
                            WorldSettings::buildQueueMax,
                            WorldSettings.Builder::buildQueueMax),
                    whole(
                            12,
                            "recruitQueueSize",
                            5,
                            WorldSettings::recruitQueueSize,
                            WorldSettings.Builder::recruitQueueSize),
                    whole(
                            13,
                            "cancelWindowSeconds",
                            600,
                            WorldSettings::cancelWindowSeconds,
                            WorldSettings.Builder::cancelWindowSeconds),
                    whole(
                            14,
                            "barbarianInitialCount",
                            30,
                            WorldSettings::barbarianInitialCount,
                            WorldSettings.Builder::barbarianInitialCount),
                    whole(
                            15,
                            "barbariansPerNewPlayer",
                            3,
                            WorldSettings::barbariansPerNewPlayer,
                            WorldSettings.Builder::barbariansPerNewPlayer),
                    flag(
                            16,
                            "barbarianGrowthEnabled",
                            true,
                            WorldSettings::barbarianGrowthEnabled,
                            WorldSettings.Builder::barbarianGrowthEnabled),
                    decimal(
                            17,
                            "tradeMaxRatio",
                            3.0,
                            WorldSettings::tradeMaxRatio,
                            WorldSettings.Builder::tradeMaxRatio),
                    whole(
                            18,
                            "npcLordCount",
                            4,
                            WorldSettings::npcLordCount,
                            WorldSettings.Builder::npcLordCount),
                    choice(
                            19,
                            "npcDifficulty",
                            NpcDifficulty.NORMAL,
                            List.of(
                                    NpcDifficulty.EASY,
                                    NpcDifficulty.NORMAL,
                                    NpcDifficulty.HARD,
                                    NpcDifficulty.CUSTOM),
                            WorldSettings::npcDifficulty,
                            WorldSettings.Builder::npcDifficulty),
                    whole(
                            20,
                            "npcThinkMinutes",
                            20,
                            WorldSettings::npcThinkMinutes,
                            WorldSettings.Builder::npcThinkMinutes),
                    flag(
                            21,
                            "guildsEnabled",
                            false,
                            WorldSettings::guildsEnabled,
                            WorldSettings.Builder::guildsEnabled),
                    whole(
                            22,
                            "guildMaxMembers",
                            10,
                            WorldSettings::guildMaxMembers,
                            WorldSettings.Builder::guildMaxMembers),
                    flag(
                            23,
                            "guildStartTogether",
                            true,
                            WorldSettings::guildStartTogether,
                            WorldSettings.Builder::guildStartTogether),
                    flag(
                            24,
                            "guildBannersEnabled",
                            false,
                            WorldSettings::guildBannersEnabled,
                            WorldSettings.Builder::guildBannersEnabled),
                    flag(
                            25,
                            "npcGuildsEnabled",
                            false,
                            WorldSettings::npcGuildsEnabled,
                            WorldSettings.Builder::npcGuildsEnabled),
                    whole(
                            26,
                            "npcGuildMaxMembers",
                            3,
                            WorldSettings::npcGuildMaxMembers,
                            WorldSettings.Builder::npcGuildMaxMembers),
                    flag(
                            27,
                            "barbarianWallsEnabled",
                            false,
                            WorldSettings::barbarianWallsEnabled,
                            WorldSettings.Builder::barbarianWallsEnabled),
                    whole(
                            28,
                            "barbarianWallStartDays",
                            3,
                            WorldSettings::barbarianWallStartDays,
                            WorldSettings.Builder::barbarianWallStartDays),
                    whole(
                            29,
                            "barbarianWallMaxLevel",
                            5,
                            WorldSettings::barbarianWallMaxLevel,
                            WorldSettings.Builder::barbarianWallMaxLevel),
                    flag(
                            30,
                            "barbarianWallsRebuild",
                            false,
                            WorldSettings::barbarianWallsRebuild,
                            WorldSettings.Builder::barbarianWallsRebuild),
                    flag(
                            31,
                            "unitLevelsEnabled",
                            false,
                            WorldSettings::unitLevelsEnabled,
                            WorldSettings.Builder::unitLevelsEnabled),
                    whole(
                            32,
                            "paladinVillagesPerSlot",
                            4,
                            WorldSettings::paladinVillagesPerSlot,
                            WorldSettings.Builder::paladinVillagesPerSlot),
                    whole(
                            33,
                            "paladinMaxSlots",
                            5,
                            WorldSettings::paladinMaxSlots,
                            WorldSettings.Builder::paladinMaxSlots),
                    flag(
                            34,
                            "bannersEnabled",
                            true,
                            WorldSettings::bannersEnabled,
                            WorldSettings.Builder::bannersEnabled),
                    decimal(
                            35,
                            "bannerDropFactor",
                            1.0,
                            WorldSettings::bannerDropFactor,
                            WorldSettings.Builder::bannerDropFactor),
                    flag(
                            36,
                            "standardTheftEnabled",
                            true,
                            WorldSettings::standardTheftEnabled,
                            WorldSettings.Builder::standardTheftEnabled),
                    flag(
                            37,
                            "npcBannersEnabled",
                            false,
                            WorldSettings::npcBannersEnabled,
                            WorldSettings.Builder::npcBannersEnabled),
                    flag(
                            38,
                            "npcLearningEnabled",
                            false,
                            WorldSettings::npcLearningEnabled,
                            WorldSettings.Builder::npcLearningEnabled),
                    flag(
                            39,
                            "npcShipmentsEnabled",
                            true,
                            WorldSettings::npcShipmentsEnabled,
                            WorldSettings.Builder::npcShipmentsEnabled),
                    decimal(
                            40,
                            "marketExchangeRatio",
                            1.5,
                            WorldSettings::marketExchangeRatio,
                            WorldSettings.Builder::marketExchangeRatio),
                    choice(
                            41,
                            "victoryMode",
                            VictoryMode.DOMINATION,
                            List.of(VictoryMode.DOMINATION, VictoryMode.KEEPS, VictoryMode.NONE),
                            WorldSettings::victoryMode,
                            WorldSettings.Builder::victoryMode),
                    whole(
                            42,
                            "dominationPercent",
                            60,
                            WorldSettings::dominationPercent,
                            WorldSettings.Builder::dominationPercent),
                    whole(
                            43,
                            "victoryHoldHours",
                            48,
                            WorldSettings::victoryHoldHours,
                            WorldSettings.Builder::victoryHoldHours),
                    whole(
                            44,
                            "keepCount",
                            5,
                            WorldSettings::keepCount,
                            WorldSettings.Builder::keepCount),
                    whole(
                            45,
                            "keepPercent",
                            51,
                            WorldSettings::keepPercent,
                            WorldSettings.Builder::keepPercent),
                    choice(
                            46,
                            "villageNameLanguage",
                            VillageNameLanguage.EN,
                            List.of(VillageNameLanguage.EN, VillageNameLanguage.DE),
                            WorldSettings::villageNameLanguage,
                            WorldSettings.Builder::villageNameLanguage),
                    flag(
                            47,
                            "nightBonusEnabled",
                            false,
                            WorldSettings::nightBonusEnabled,
                            WorldSettings.Builder::nightBonusEnabled),
                    whole(
                            48,
                            "nightBonusStartHour",
                            23,
                            WorldSettings::nightBonusStartHour,
                            WorldSettings.Builder::nightBonusStartHour),
                    whole(
                            49,
                            "nightBonusEndHour",
                            7,
                            WorldSettings::nightBonusEndHour,
                            WorldSettings.Builder::nightBonusEndHour),
                    decimal(
                            50,
                            "nightBonusFactor",
                            2.0,
                            WorldSettings::nightBonusFactor,
                            WorldSettings.Builder::nightBonusFactor),
                    flag(
                            51,
                            "archersEnabled",
                            false,
                            WorldSettings::archersEnabled,
                            WorldSettings.Builder::archersEnabled),
                    flag(
                            52,
                            "moraleEnabled",
                            true,
                            WorldSettings::moraleEnabled,
                            WorldSettings.Builder::moraleEnabled),
                    whole(
                            53,
                            "moraleFloor",
                            30,
                            WorldSettings::moraleFloor,
                            WorldSettings.Builder::moraleFloor),
                    decimal(
                            54,
                            "noblePriceStep",
                            0.25,
                            WorldSettings::noblePriceStep,
                            WorldSettings.Builder::noblePriceStep),
                    whole(
                            55,
                            "automationVillages",
                            3,
                            WorldSettings::automationVillages,
                            WorldSettings.Builder::automationVillages),
                    flag(
                            56,
                            "tutorialEnabled",
                            true,
                            WorldSettings::tutorialEnabled,
                            WorldSettings.Builder::tutorialEnabled),
                    flag(
                            57,
                            "soloMode",
                            false,
                            WorldSettings::soloMode,
                            WorldSettings.Builder::soloMode),
                    choice(
                            58,
                            "mode",
                            WorldMode.STANDARD,
                            List.of(WorldMode.STANDARD, WorldMode.BLITZ, WorldMode.TURNS),
                            WorldSettings::mode,
                            WorldSettings.Builder::mode),
                    whole(
                            59,
                            "restStartHour",
                            23,
                            WorldSettings::restStartHour,
                            WorldSettings.Builder::restStartHour),
                    whole(
                            60,
                            "restEndHour",
                            8,
                            WorldSettings::restEndHour,
                            WorldSettings.Builder::restEndHour),
                    choice(
                            61,
                            "startLevel",
                            StartLevel.VILLAGE,
                            List.of(StartLevel.VILLAGE, StartLevel.TOWN),
                            WorldSettings::startLevel,
                            WorldSettings.Builder::startLevel),
                    choice(
                            62,
                            "turnPace",
                            TurnPace.TABLE,
                            List.of(TurnPace.TABLE, TurnPace.DAILY),
                            WorldSettings::turnPace,
                            WorldSettings.Builder::turnPace),
                    whole(
                            63,
                            "turnMinutes",
                            4,
                            WorldSettings::turnMinutes,
                            WorldSettings.Builder::turnMinutes),
                    setting(
                            64,
                            "turnHours",
                            List.of(12, 20),
                            HOURS,
                            WorldSettings::turnHours,
                            WorldSettings.Builder::turnHours),
                    whole(
                            65,
                            "turnLimit",
                            40,
                            WorldSettings::turnLimit,
                            WorldSettings.Builder::turnLimit),
                    custom(101, "productionFactor", 0.9, DECIMAL, Difficulty::productionFactor),
                    custom(102, "boostBelow", 0.5, DECIMAL, Difficulty::boostBelow),
                    custom(103, "boostFactor", 1.25, DECIMAL, Difficulty::boostFactor),
                    custom(104, "leadMargin", 1.25, DECIMAL, Difficulty::leadMargin),
                    custom(
                            105,
                            "attacksPerPlayerPerDay",
                            4,
                            WHOLE,
                            Difficulty::attacksPerPlayerPerDay),
                    custom(
                            106,
                            "attacksPerHumanPerDay",
                            8,
                            WHOLE,
                            Difficulty::attacksPerHumanPerDay),
                    custom(107, "quietHours", true, FLAG, Difficulty::quietHours),
                    custom(108, "spareLastVillage", true, FLAG, Difficulty::spareLastVillage),
                    custom(109, "buildQuietFrom", "23:00", TIME, Difficulty::buildQuietFrom),
                    custom(110, "buildQuietTo", "07:00", TIME, Difficulty::buildQuietTo),
                    custom(111, "farmLootShare", 0.75, DECIMAL, Difficulty::farmLootShare),
                    custom(112, "farmRest", true, FLAG, Difficulty::farmRest),
                    new Field<>(
                            121,
                            "blitzMinutes",
                            0,
                            FIVE_MINUTES,
                            SeedCode::blitzMinutes,
                            (draft, minutes) -> draft.blitzMinutes = minutes));

    private static int toInt(long value) {
        if (value > Integer.MAX_VALUE) {
            throw SeedCode.invalid();
        }
        return (int) value;
    }

    // ---- short ways to write the table ----

    private static <T> Field<T> setting(
            int number,
            String name,
            T byDefault,
            Form<T> form,
            Function<WorldSettings, T> get,
            BiConsumer<WorldSettings.Builder, T> set) {
        return new Field<>(
                number,
                name,
                byDefault,
                form,
                code -> get.apply(code.settings()),
                (draft, value) -> set.accept(draft.settings, value));
    }

    private static Field<Boolean> flag(
            int number,
            String name,
            boolean byDefault,
            Function<WorldSettings, Boolean> get,
            BiConsumer<WorldSettings.Builder, Boolean> set) {
        return setting(number, name, byDefault, FLAG, get, set);
    }

    private static Field<Integer> whole(
            int number,
            String name,
            int byDefault,
            Function<WorldSettings, Integer> get,
            BiConsumer<WorldSettings.Builder, Integer> set) {
        return setting(number, name, byDefault, WHOLE, get, set);
    }

    private static Field<Double> decimal(
            int number,
            String name,
            double byDefault,
            Function<WorldSettings, Double> get,
            BiConsumer<WorldSettings.Builder, Double> set) {
        return setting(number, name, byDefault, DECIMAL, get, set);
    }

    /** A constant of an enum, by its place in {@code values} (not its ordinal, which can move). */
    private static <E extends Enum<E>> Field<E> choice(
            int number,
            String name,
            E byDefault,
            List<E> values,
            Function<WorldSettings, E> get,
            BiConsumer<WorldSettings.Builder, E> set) {
        Form<E> form =
                new Form<>(
                        (value, bits) -> bits.number(values.indexOf(value), 0),
                        (bits, ignored) -> {
                            long index = bits.number(0);
                            if (index >= values.size()) {
                                throw SeedCode.newer();
                            }
                            return values.get((int) index);
                        });
        return setting(number, name, byDefault, form, get, set);
    }

    /** A value of the CUSTOM difficulty; the default while the world plays another one. */
    private static <T> Field<T> custom(
            int number, String name, T byDefault, Form<T> form, Function<Difficulty, T> get) {
        return new Field<>(
                number,
                name,
                byDefault,
                form,
                code -> {
                    Difficulty custom = code.settings().npcCustom();
                    return code.settings().npcDifficulty() == NpcDifficulty.CUSTOM && custom != null
                            ? get.apply(custom)
                            : byDefault;
                },
                (draft, value) -> draft.custom.put(name, value));
    }
}
