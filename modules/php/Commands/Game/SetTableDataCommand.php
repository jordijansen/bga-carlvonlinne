<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Commands\Game;

use Bga\Games\carlvonlinne\Commands\BaseCommand;
use Bga\Games\carlvonlinne\Game;

/**
 * Sets a public global (e.g. NEXT_TURN_ORDER) with undo, and sends it to the client as gamedatas[$clientKey]
 * (`tableData` notification). The optional log message is sent with do() only (undo updates silently).
 */
class SetTableDataCommand extends BaseCommand
{
    public mixed $oldValue;

    public function __construct(public string $key, public string $clientKey, public mixed $newValue,
                                public string $message = '', public array $args = [])
    {
        $this->oldValue = Game::$instance->globals->get($key);
    }

    public function do()
    {
        self::apply($this->key, $this->clientKey, $this->newValue, $this->message, $this->args);
    }

    public function undo()
    {
        self::apply($this->key, $this->clientKey, $this->oldValue);
    }

    public static function apply(string $key, string $clientKey, mixed $value, string $message = '', array $args = []): void
    {
        // values come back from the command log as stdClass objects: store plain arrays
        $value = json_decode(json_encode($value), true);
        Game::$instance->globals->set($key, $value);
        Game::$instance->notify->all('tableData', $message, [...json_decode(json_encode($args), true) ?? [], 'key' => $clientKey, 'value' => $value]);
    }
}
