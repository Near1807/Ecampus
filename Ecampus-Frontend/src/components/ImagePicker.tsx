import { useRef, type ChangeEvent } from "react";
import { Button } from "./Button.tsx";

/** A picture chosen by the user and not uploaded yet. */
export interface PickedImage {
    file: File;
    /** Temporary browser address used to show the preview. */
    previewUrl: string;
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Frees the browser memory used by a preview. Call it when the picture is abandoned or uploaded.
 *
 * @param image - The picture whose preview is no longer needed, or null (nothing to do).
 */
export function releaseImage(image: PickedImage | null) {
    if (image) URL.revokeObjectURL(image.previewUrl);
}

interface ImagePickerProps {
    /** Accessible name of the file field. */
    label: string;
    /** Address of the picture to show: the new one chosen, or the one already saved. null = no picture. */
    currentUrl: string | null;
    /** Called with the picture chosen on the device (it replaces the current one). */
    onPick: (image: PickedImage) => void;
    /** Called when the user removes the picture. */
    onRemove: () => void;
    /** Called with a message when a file is refused, and with an empty text when a new choice starts. */
    onError: (message: string) => void;
    /** Maximum size of the picture, in megabytes. */
    maxSizeMb: number;
}

/**
 * Chooses the single picture of an announcement: shows it, with a button to change it and one to remove it.
 * Only jpeg, png and webp files are accepted.
 *
 * @param props - The picture shown, the limit, and the handlers.
 * @returns The "add" button, or the preview with the "change" and "remove" buttons.
 */
export function ImagePicker({ label, currentUrl, onPick, onRemove, onError, maxSizeMb }: ImagePickerProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        // Empty the field so that choosing the same file again triggers a new change.
        event.target.value = "";
        onError("");
        if (!file) return;

        if (!ACCEPTED_TYPES.includes(file.type)) {
            onError("Seuls les fichiers JPEG, PNG et WebP sont acceptés.");
            return;
        }
        if (file.size > maxSizeMb * 1024 * 1024) {
            onError("La photo doit faire " + maxSizeMb + " Mo au maximum.");
            return;
        }
        onPick({ file, previewUrl: URL.createObjectURL(file) });
    }

    return (
        <div className="flex flex-col gap-3">
            <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                aria-label={label}
                className="hidden"
                onChange={handleChange}
            />
            {currentUrl === null ? (
                <div>
                    <Button variant="secondary" icon="add_photo_alternate" onClick={() => inputRef.current?.click()}>
                        Ajouter une photo
                    </Button>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-4">
                    <img src={currentUrl} alt="Photo de l'annonce" className="h-32 w-32 rounded-sm bg-panel object-cover" />
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" icon="sync" onClick={() => inputRef.current?.click()}>
                            Changer la photo
                        </Button>
                        <Button variant="ghost" icon="close" onClick={onRemove}>
                            Retirer
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
