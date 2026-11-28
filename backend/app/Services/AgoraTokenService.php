<?php

namespace App\Services;

/**
 * Agora RTC Token007 & Channel Helper (matches official AgoraIO RtcTokenBuilder2 spec).
 *
 * Supports both:
 *  - Testing Mode (App ID only, when AGORA_APP_CERTIFICATE is empty -> token is null)
 *  - Secured Mode (App ID + 32-char hex App Certificate -> generates Token007 dynamically)
 */
class AgoraTokenService
{
    private const VERSION = '007';
    private const SERVICE_TYPE_RTC = 1;
    private const PRIVILEGE_JOIN_CHANNEL = 1;
    private const PRIVILEGE_PUBLISH_AUDIO = 2;
    private const PRIVILEGE_PUBLISH_VIDEO = 3;
    private const PRIVILEGE_PUBLISH_DATA = 4;

    public static function sanitizeChannelName(?string $channel): string
    {
        $clean = preg_replace('/[^a-zA-Z0-9_-]/', '-', (string) $channel);
        $clean = trim((string) preg_replace('/-+/', '-', (string) $clean), '-');
        if ($clean === '') {
            return 'pnp-emergency-line';
        }

        return substr($clean, 0, 64);
    }

    public static function buildChannelName(string $role, ?string $incidentId, int|string|null $timestamp = null): string
    {
        $safeRole = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $role) ?: 'call');
        $safeInc = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($incidentId ?? ''));
        $tsPart = substr((string) ($timestamp ?: (int) (microtime(true) * 1000)), -6);

        $raw = $safeInc !== ''
            ? "pnp-{$safeRole}-inc{$safeInc}-{$tsPart}"
            : "pnp-{$safeRole}-{$tsPart}";

        return self::sanitizeChannelName($raw);
    }

    public static function isUuid32(?string $val): bool
    {
        return is_string($val) && strlen($val) === 32 && ctype_xdigit($val);
    }

    /**
     * Generate an Agora RTC Token007 for the given channel and numeric UID.
     * Returns null when App Certificate is unset (Testing Mode).
     */
    public static function buildRtcToken(
        string $appId,
        ?string $appCertificate,
        string $channelName,
        int $uid,
        int $expireSeconds = 3600
    ): ?string {
        $cert = trim((string) $appCertificate);
        if (!self::isUuid32($appId) || !self::isUuid32($cert)) {
            return null;
        }

        $issueTs = time();
        $salt = random_int(1, 99999999);

        $privileges = [
            self::PRIVILEGE_JOIN_CHANNEL => $expireSeconds,
            self::PRIVILEGE_PUBLISH_AUDIO => $expireSeconds,
            self::PRIVILEGE_PUBLISH_VIDEO => $expireSeconds,
            self::PRIVILEGE_PUBLISH_DATA => $expireSeconds,
        ];
        ksort($privileges);

        $privPacked = pack('v', count($privileges));
        foreach ($privileges as $k => $v) {
            $privPacked .= pack('v', $k) . pack('V', $v);
        }

        $uidStr = $uid === 0 ? '' : (string) $uid;
        $serviceRtc = pack('v', self::SERVICE_TYPE_RTC)
            . $privPacked
            . self::packString($channelName)
            . self::packString($uidStr);

        $data = self::packString($appId)
            . pack('V', $issueTs)
            . pack('V', $expireSeconds)
            . pack('V', $salt)
            . pack('v', 1) // 1 service (ServiceRtc)
            . $serviceRtc;

        $hh = hash_hmac('sha256', $cert, pack('V', $issueTs), true);
        $signing = hash_hmac('sha256', $hh, pack('V', $salt), true);
        $signature = hash_hmac('sha256', $data, $signing, true);

        $compressed = zlib_encode(self::packString($signature) . $data, ZLIB_ENCODING_DEFLATE);
        if ($compressed === false) {
            return null;
        }

        return self::VERSION . base64_encode($compressed);
    }

    private static function packString(string $str): string
    {
        return pack('v', strlen($str)) . $str;
    }
}
