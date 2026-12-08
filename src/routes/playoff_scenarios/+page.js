import { getPlayoffScenarios } from '$lib/utils/helper';

export async function load() {
    return {
        scenariosData: getPlayoffScenarios(),
    };
}
