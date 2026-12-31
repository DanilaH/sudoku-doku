package ru.danilah.sudokudoku;

import org.junit.Test;
import static org.junit.Assert.*;

public class NativePolicyTest {
    @Test public void hapticsOnlyAcceptCurrentGameplayFeedbackOnce() {
        HapticPolicy policy = new HapticPolicy();
        assertFalse(policy.accept("input", 5, 6));
        policy.resume(25);
        assertFalse(policy.accept("note", 30, 31));
        assertFalse(policy.accept(null, 30, 31));
        assertTrue(policy.accept("input", 30, 31));
        assertFalse(policy.accept("input", 30, 32));
        assertFalse(policy.accept("input", 100, 251));
        assertTrue(policy.accept("group", 252, 255));
        policy.pause();
        assertFalse(policy.accept("win", 312, 320));
        policy.resume(340);
        assertFalse(policy.accept("win", 330, 350));
        assertTrue(policy.accept("win", 351, 355));
    }

    @Test public void firstInstallAttributionSurvivesUpdatesAndDoesNotGuess() {
        String first = InstallSource.resolve(null, 1, 1, "ru.vk.store", "com.nashstore");
        assertEquals("rustore", first);
        assertEquals(first, InstallSource.resolve(first, 1, 2, null, "com.nashstore"));
        assertEquals("unknown", InstallSource.resolve(null, 1, 2, null, "ru.vk.store"));
        assertEquals("unknown", InstallSource.resolve(null, 0, 0, "ru.vk.store", null));
        assertEquals("unknown", InstallSource.resolve(null, 1, 1, "unrecognized", null));
        assertEquals("nashstore", InstallSource.resolve(null, 1, 1, null, "com.nashstore"));
        assertEquals("unknown", InstallSource.resolve("unknown", 1, 1, null, "ru.vk.store"));
    }

    @Test public void coordinatesSubtractInsetsAndRoundInwards() {
        BannerPlacement slot = BannerPlacement.map(12.25, 700.1, 335.5, 80, 360, 800,
            1080, 2400, 12, 66, 12, 66, 1080, 2400);
        assertNotNull(slot);
        assertEquals(37, slot.left);
        assertEquals(2101, slot.top);
        assertEquals(1006, slot.width);
        assertEquals(239, slot.height);
        assertEquals(0, slot.reserveFor(239));
        assertEquals(81, slot.reserveFor(240));
    }

    @Test public void fractionalScaleReachesSafeBounds() {
        BannerPlacement measured = BannerPlacement.map(0, 720, 375.25, 80, 375.25, 800,
            1126, 2400, 0, 20, 0, 20, 1126, 2400);
        assertNotNull(measured);
        assertTrue(measured.left + measured.width <= 1126);
        assertTrue(measured.top + measured.height <= 2400);
    }

    @Test public void rejectRotatedAndClippedSlots() {
        assertNull(BannerPlacement.map(0, 720, 360, 80, 360, 800, 2400, 1080, 0, 0, 0, 0, 2400, 1080));
        assertNull(BannerPlacement.map(0, 720, 360, 80, 360, 800, 1080, 2400, 0, 0, 0, 0, 1080, 2399));
        assertNull(BannerPlacement.map(0, 720, 360, 80, 360, 800, 1080, 2400, 0, 0, 15, 0, 1080, 2400));
        assertNull(BannerPlacement.map(Double.NaN, 720, 360, 80, 360, 800, 1080, 2400, 0, 0, 0, 0, 1080, 2400));
    }

    @Test public void bridgeVersionsRejectAmbiguousValues() {
        assertEquals(1L, BannerPlacement.revision(1));
        assertEquals(4294967296L, BannerPlacement.revision(4294967296L));
        assertEquals(44L, BannerPlacement.revision(44.0));
        for (Object value : new Object[]{null,"1",Double.NaN,1.2,-1,9007199254740992L})
            assertEquals(-1L, BannerPlacement.revision(value));
    }

    @Test public void missingOpenCanExpireButShownAdsStayBlocked() {
        AdSession first = new AdSession();
        assertTrue(first.canExpire());
        assertTrue(first.finish());
        assertFalse(first.opened());
        assertFalse(first.recordImpression());
        assertFalse(first.finish());
        AdSession next = new AdSession();
        assertTrue(next.opened());
        assertFalse(next.canExpire());
        assertTrue(next.recordImpression());
        assertFalse(next.recordImpression());
        assertTrue(next.finish());
        assertTrue(next.wasShown());
        assertTrue(next.hadImpression());
        assertFalse(next.finish());
    }

    @Test public void earlyImpressionAlsoPreventsExpiry() {
        AdSession session = new AdSession();
        assertTrue(session.recordImpression());
        assertFalse(session.canExpire());
        assertTrue(session.wasShown());
    }

    @Test public void retryDelaySurvivesResumeIsCappedAndResetsOnSuccess() {
        AdSession.Retry delay = new AdSession.Retry();
        long first = delay.failed(1000);
        assertTrue(first > 0);
        assertEquals(first - 1, delay.remaining(1001));
        assertEquals(0, delay.remaining(1000 + first));
        assertTrue(delay.failed(1000 + first) > first);
        for (int i = 0; i < 50; i++) assertTrue(delay.failed(1) <= 240000L);
        delay.reset();
        assertEquals(0L, delay.remaining(1));
        assertEquals(first, delay.failed(10));
    }
}
