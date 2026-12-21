import { Box, List, ListSubheader, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import { themeChoices, useThemeChoice, type ThemeChoice } from '../theme/ThemeChoice';

// The switch of the look in the menu, below the language switch: `system` follows the operating
// system, `light` and `dark` override it.
export function ThemeSwitch() {
  const texts = useTexts();
  const { choice, chooseTheme } = useThemeChoice();
  return (
    <List subheader={<ListSubheader id="menu-theme">{texts('menu.theme')}</ListSubheader>}>
      <Box sx={{ paddingX: 2, paddingBottom: 1 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={choice}
          aria-labelledby="menu-theme"
          onChange={(_event, chosen: ThemeChoice | null) => chosen && chooseTheme(chosen)}
        >
          {themeChoices.map((offered) => (
            <ToggleButton key={offered} value={offered} sx={{ textTransform: 'none' }}>
              {texts(`theme.${offered}`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
    </List>
  );
}
