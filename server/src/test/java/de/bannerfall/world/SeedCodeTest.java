package de.bannerfall.world;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import de.bannerfall.npc.NpcBalanceSettings.Difficulty;
import de.bannerfall.npc.NpcDifficulty;
import java.lang.reflect.RecordComponent;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Seed codes as text (02-game-rules §34); the worlds they make: {@code SeedCodeWorldTest}. */
class SeedCodeTest {

    private static final long SEED = 987_654_321_098L;

    /** Not in a code: every world has its own name and invite code. */
    private static final Set<String> LEFT_OUT = Set.of("name", "inviteCode");

    private static final Difficulty CUSTOM =
            new Difficulty(1.35, 0.45, 1.05, 3, 11, 40, false, false, "21:45", "09:05", 0.3, false);

    // ---- every setting ----

    @Test
    void everySettingHasAFieldNumber() {
        Set<String> fields =
                SeedCodeFields.ALL.stream()
                        .map(SeedCodeFields.Field::name)
                        .collect(Collectors.toSet());

        for (RecordComponent component : WorldSettings.class.getRecordComponents()) {
            String name = component.getName();
            if (!LEFT_OUT.contains(name) && !name.equals("npcCustom")) {
                assertThat(fields)
                        .as("the world setting %s needs a line in SeedCodeFields", name)
                        .contains(name);
            }
        }
        for (RecordComponent component : Difficulty.class.getRecordComponents()) {
            assertThat(fields)
                    .as("the CUSTOM value %s needs a line in SeedCodeFields", component.getName())
                    .contains(component.getName());
        }
    }

    @Test
    void theFieldNumbersRiseAndAreUsedOnce() {
        List<Integer> numbers =
                SeedCodeFields.ALL.stream().<Integer>map(SeedCodeFields.Field::number).toList();

        assertThat(numbers).isSorted().doesNotHaveDuplicates();
    }

    @Test
    void eachSettingAloneSurvivesTheRoundTrip() throws Exception {
        for (RecordComponent component : WorldSettings.class.getRecordComponents()) {
            if (LEFT_OUT.contains(component.getName()) || component.getName().equals("npcCustom")) {
                continue;
            }
            for (Object value : values(component.getType())) {
                WorldSettings settings = with(WorldSettings.defaults(), component, value);
                if (settings.npcDifficulty() == NpcDifficulty.CUSTOM) {
                    settings = settings.toBuilder().npcCustom(CUSTOM).build();
                }
                assertThat(SeedCode.parse(code(settings)).settings())
                        .as("%s = %s", component.getName(), value)
                        .isEqualTo(settings);
            }
        }
    }

    @Test
    void anyMixOfSettingsSurvivesTheRoundTrip() throws Exception {
        Random random = new Random(5);
        for (int round = 0; round < 300; round++) {
            WorldSettings settings = WorldSettings.defaults();
            for (RecordComponent component : WorldSettings.class.getRecordComponents()) {
                String name = component.getName();
                if (!LEFT_OUT.contains(name) && !name.equals("npcCustom") && random.nextBoolean()) {
                    List<Object> values = values(component.getType());
                    settings = with(settings, component, values.get(random.nextInt(values.size())));
                }
            }
            if (settings.npcDifficulty() == NpcDifficulty.CUSTOM) {
                settings = settings.toBuilder().npcCustom(CUSTOM).build();
            }
            long seed = random.nextLong(1L << SeedCode.SEED_BITS);
            SeedCode code = new SeedCode(SeedCode.VERSION, seed, settings, 5 * round);

            assertThat(SeedCode.parse(code.text())).isEqualTo(code);
        }
    }

    @Test
    void hugeAndTinyCustomNumbersDoNotBreakTheCode() {
        for (double factor : new double[] {1e300, 1e-300, 1234567890.123, 0.1 + 0.2, 1e7}) {
            WorldSettings settings =
                    WorldSettings.builder()
                            .npcDifficulty(NpcDifficulty.CUSTOM)
                            .npcCustom(
                                    new Difficulty(
                                            factor, 0, 1, 1, 0, 0, true, true, "00:00", "23:59", 0,
                                            true))
                            .build();

            assertThat(SeedCode.parse(code(settings)).settings()).isEqualTo(settings);
        }
    }

    @Test
    void aDecimalLargerThanAnyNumberIsNoCode() {
        List<SeedCodeFields.Field<?>> decimals =
                SeedCodeFields.ALL.stream()
                        .filter(field -> field.byDefault() instanceof Double)
                        .toList();
        assertThat(decimals).hasSizeGreaterThan(10);
        for (SeedCodeFields.Field<?> field : decimals) {
            // a 5 with 500 zeros before the point
            var bits = new SeedCodeBits.Writer();
            bits.number(field.number() - 1, 0);
            bits.number(1500, 0);
            bits.number(5, 3);
            var reader = new SeedCodeBits.Reader(bits.padded(5));

            assertThatThrownBy(() -> SeedCodeFields.read(SeedCode.VERSION, SEED, reader))
                    .as(field.name())
                    .isInstanceOfSatisfying(
                            ApiException.class,
                            e -> assertThat(e.code()).isEqualTo(ErrorCode.SEED_CODE_INVALID));
        }
    }

    @Test
    void customValuesOfAnotherDifficultyAreNotInTheCode() {
        WorldSettings unused = WorldSettings.builder().npcCustom(CUSTOM).build();

        assertThat(code(unused)).isEqualTo(code(WorldSettings.defaults()));
    }

    // ---- what saved codes depend on ----

    @Test
    void savedCodesKeepTheirMeaning() {
        // Codes people have saved. If one of these fails, a number or a frozen default in
        // SeedCodeFields has changed: put it back.
        assertThat(code(WorldSettings.defaults())).isEqualTo("BF1-WQTC-HWYA-VV7");
        assertThat(new SeedCode(1, SEED, blitz(), 52 * 60).text())
                .isEqualTo("BF1-WQTC-HWYA-SRNJ-5HQE-40JA-W88J-W71D-8D96-G7G1-7GF4-R");
        assertThat(
                        code(
                                WorldSettings.builder()
                                        .npcDifficulty(NpcDifficulty.CUSTOM)
                                        .npcCustom(CUSTOM)
                                        .build()))
                .isEqualTo("BF1-WQTC-HWYA-1680-MK13-XKBC-E7Q9-SGW0-MGR2-56NR-8CV");
        assertThat(code(turns())).isEqualTo("BF1-WQTC-HWYA-X30G-036V-AN59-X4K0-SWW");
    }

    @Test
    void theStartingPointsHaveShortCodes() {
        assertThat(code(friends())).hasSizeLessThanOrEqualTo(40);
        assertThat(new SeedCode(1, SEED, blitz(), 52 * 60).text()).hasSizeLessThanOrEqualTo(80);
    }

    // ---- reading what people paste ----

    @Test
    void spacesDashesAndLowerCaseDoNotMatter() {
        String code = new SeedCode(1, SEED, blitz(), 52 * 60).text();
        SeedCode expected = SeedCode.parse(code);

        List<Function<String, String>> pastes =
                List.of(
                        String::toLowerCase,
                        c -> c.replace("-", ""),
                        c -> "  " + c.replace("-", " - ") + "\n",
                        c -> c.replace('-', '\u2013'),
                        c -> c.replace("-", "-\u200b"),
                        c -> c.substring(0, 20) + "\r\n" + c.substring(20),
                        c -> c.replace('0', 'O').replace('1', 'l'),
                        c -> c.replace('0', 'o').replace('1', 'I'));
        for (Function<String, String> paste : pastes) {
            assertThat(SeedCode.parse(paste.apply(code))).isEqualTo(expected);
        }
    }

    @Test
    void everySingleTypoIsFound() {
        String code = code(friends());
        for (int i = 0; i < code.length(); i++) {
            if (code.charAt(i) != '-') {
                char other = code.charAt(i) == '7' ? '8' : '7';
                assertRefused(
                        code.substring(0, i) + other + code.substring(i + 1),
                        ErrorCode.SEED_CODE_INVALID);
            }
        }
        assertRefused(code.substring(0, code.length() - 1), ErrorCode.SEED_CODE_INVALID);
        assertRefused(code + "7", ErrorCode.SEED_CODE_INVALID);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {"", "-", "BF", "BF1", "BF1-", "BF1-7K2M", "hello", "BFP1|Plan|HQ5", "ÄÖÜ"})
    void otherTextIsNoCode(String text) {
        assertRefused(text, ErrorCode.SEED_CODE_INVALID);
    }

    @Test
    void anotherVersionStillBringsTheSettingsButAnotherMap() {
        SeedCode later = new SeedCode(SeedCode.VERSION + 1, SEED, blitz(), 0);

        SeedCode read = SeedCode.parse(later.text());

        assertThat(read.settings()).isEqualTo(blitz());
        assertThat(read.sameMap()).isFalse();
        assertThat(SeedCode.parse(code(blitz())).sameMap()).isTrue();
    }

    // ---- helpers ----

    private static void assertRefused(String text, ErrorCode expected) {
        assertThatThrownBy(() -> SeedCode.parse(text))
                .as(text)
                .isInstanceOfSatisfying(
                        ApiException.class, e -> assertThat(e.code()).isEqualTo(expected));
    }

    private static String code(WorldSettings settings) {
        return new SeedCode(1, SEED, settings, 0).text();
    }

    /** The wizard's friends' round. */
    private static WorldSettings friends() {
        return WorldSettings.builder()
                .speed(6)
                .beginnerProtectionHours(36)
                .guildsEnabled(true)
                .nightBonusEnabled(true)
                .build();
    }

    /** The wizard's Blitz. */
    private static WorldSettings blitz() {
        return WorldSettings.builder()
                .mode(WorldMode.BLITZ)
                .startLevel(StartLevel.TOWN)
                .speed(48)
                .unitSpeed(0.4)
                .beginnerProtectionHours(3)
                .cancelWindowSeconds(60)
                .buildQueueSize(10)
                .buildQueueMax(20)
                .mapSpread(MapSpread.CLOSE)
                .mapSize(80)
                .nobleMaxDistance(56)
                .barbarianInitialCount(20)
                .guildsEnabled(true)
                .tutorialEnabled(false)
                .victoryHoldHours(2)
                .build();
    }

    /** A round in turns, by the day. */
    private static WorldSettings turns() {
        return WorldSettings.builder()
                .mode(WorldMode.TURNS)
                .startLevel(StartLevel.TOWN)
                .speed(2)
                .beginnerProtectionHours(120)
                .turnPace(TurnPace.DAILY)
                .turnMinutes(10)
                .turnHours(List.of(7, 20))
                .turnLimit(30)
                .build();
    }

    private static List<Object> values(Class<?> type) {
        if (type == int.class) {
            return List.of(0, 1, 7, 8, 100, 86_400, 1_000_000);
        }
        if (type == double.class) {
            return List.of(0.0, 0.1, 0.25, 1.0, 2.5, 48.0, 100.0, 12.345);
        }
        if (type == boolean.class) {
            return List.of(true, false);
        }
        if (type == List.class) { // the hours of the turns
            return List.of(List.of(0), List.of(12, 20), List.of(0, 6, 12, 23));
        }
        return List.<Object>copyOf(Arrays.asList(type.getEnumConstants()));
    }

    private static WorldSettings with(WorldSettings base, RecordComponent component, Object value)
            throws Exception {
        WorldSettings.Builder builder = base.toBuilder();
        WorldSettings.Builder.class
                .getMethod(component.getName(), component.getType())
                .invoke(builder, value);
        return builder.build();
    }
}
