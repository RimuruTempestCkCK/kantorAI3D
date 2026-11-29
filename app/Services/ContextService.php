<?php
declare(strict_types=1);

/**
 * Builds bounded, relevant context from Memories and Knowledge Base documents
 * without sending unbounded data to Gemini.
 *
 * Also provides buildSystemPrompt() which enriches an employee's base
 * system_instruction with their skills so Gemini actually uses them.
 */
final class ContextService
{
    /**
     * Build a fully-enriched system prompt for an AI employee.
     *
     * Appends a structured KEAHLIAN (skills) block so Gemini is aware of
     * the agent's expertise and prioritises it in every response.
     *
     * @param array       $emp        Row from ai_employees (must include system_instruction & skills)
     * @param string|null $extraSuffix Optional extra text appended after the skills block
     * @return string
     */
    public static function buildSystemPrompt(array $emp, ?string $extraSuffix = null): string
    {
        $base = trim((string) ($emp['system_instruction'] ?? ''));
        if ($base === '') {
            $base = "Anda adalah {$emp['name']} ({$emp['role_title']}) di Kantor AI.";
        }

        // Decode skills — stored as JSON array of strings
        $rawSkills = $emp['skills'] ?? null;
        $skillList = [];
        if (is_string($rawSkills) && $rawSkills !== '') {
            $decoded = json_decode($rawSkills, true);
            if (is_array($decoded)) {
                $skillList = array_filter(array_map('trim', $decoded));
            }
        } elseif (is_array($rawSkills)) {
            $skillList = array_filter(array_map('trim', $rawSkills));
        }

        $prompt = $base;

        if (!empty($skillList)) {
            $skillBullets = implode("\n", array_map(fn($s) => "  • {$s}", $skillList));
            $prompt .= "\n\nKEAHLIAN ANDA:\n{$skillBullets}"
                     . "\n\nGunakan keahlian di atas sebagai sudut pandang utama ketika menjawab, mengerjakan task, atau berdiskusi."
                     . " Jika task berada dalam lingkup keahlian Anda, berikan solusi teknis yang mendalam dan spesifik."
                     . " Jika di luar keahlian Anda, akui dengan jujur dan arahkan ke kolega yang lebih tepat.";
        }

        if ($extraSuffix !== null && trim($extraSuffix) !== '') {
            $prompt .= "\n\n" . trim($extraSuffix);
        }

        return $prompt;
    }

    public static function buildContext(string $queryText, ?int $projectId = null): string
    {
        $pdo = Database::connection();
        $sections = [];

        // 1. Active Memories (company, preference, instruction, and matching project)
        if ($projectId !== null) {
            $stmt = $pdo->prepare(
                'SELECT category, title, content FROM memories
                 WHERE is_active = 1 AND (project_id IS NULL OR project_id = ?)
                 ORDER BY CASE WHEN project_id = ? THEN 0 ELSE 1 END, id DESC LIMIT 10'
            );
            $stmt->execute([$projectId, $projectId]);
        } else {
            $stmt = $pdo->query(
                'SELECT category, title, content FROM memories
                 WHERE is_active = 1 AND project_id IS NULL
                 ORDER BY id DESC LIMIT 8'
            );
        }

        $memories = $stmt->fetchAll();
        if (!empty($memories)) {
            $memLines = array_map(
                fn($m) => "- [{$m['category']}] {$m['title']}: " . mb_substr((string) $m['content'], 0, 500),
                $memories
            );
            $sections[] = "=== MEMORI KANTOR & PREFERENSI ===\n" . implode("\n", $memLines);
        }

        // 2. Relevant Knowledge Base Documents (keyword matching on title/description/extracted_text)
        $keywords = self::extractKeywords($queryText);
        if (!empty($keywords) || $projectId !== null) {
            $sql = 'SELECT id, title, category, extracted_text FROM knowledge_documents WHERE deleted_at IS NULL';
            $params = [];
            if ($projectId !== null) {
                $sql .= ' AND (project_id IS NULL OR project_id = ?)';
                $params[] = $projectId;
            }
            if (!empty($keywords)) {
                $likes = [];
                foreach (array_slice($keywords, 0, 4) as $kw) {
                    $likes[] = '(title LIKE ? OR category LIKE ? OR extracted_text LIKE ?)';
                    $pattern = '%' . $kw . '%';
                    $params[] = $pattern;
                    $params[] = $pattern;
                    $params[] = $pattern;
                }
                $sql .= ' AND (' . implode(' OR ', $likes) . ')';
            }
            $sql .= ' ORDER BY updated_at DESC LIMIT 3';

            $docStmt = $pdo->prepare($sql);
            $docStmt->execute($params);
            $docs = $docStmt->fetchAll();

            if (!empty($docs)) {
                $docLines = [];
                foreach ($docs as $d) {
                    $snippet = mb_substr((string) ($d['extracted_text'] ?? ''), 0, 1500);
                    if ($snippet !== '') {
                        $docLines[] = "--- Dokumen: {$d['title']} ({$d['category']}) ---\n{$snippet}";
                    }
                }
                if (!empty($docLines)) {
                    $sections[] = "=== REFERENSI KNOWLEDGE BASE RELEVAN ===\n" . implode("\n\n", $docLines);
                }
            }
        }

        return implode("\n\n", $sections);
    }

    private static function extractKeywords(string $text): array
    {
        $clean = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', mb_strtolower($text));
        $words = preg_split('/\s+/', (string) $clean, -1, PREG_SPLIT_NO_EMPTY);
        $stop = ['yang', 'dan', 'untuk', 'dari', 'dengan', 'atau', 'pada', 'adalah', 'ini', 'itu', 'ke', 'di', 'buat', 'tolong', 'saya', 'kami'];
        $filtered = [];
        foreach ($words as $w) {
            if (mb_strlen($w) >= 4 && !in_array($w, $stop, true)) {
                $filtered[$w] = true;
            }
        }
        return array_keys($filtered);
    }
}
